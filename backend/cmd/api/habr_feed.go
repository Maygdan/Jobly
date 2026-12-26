package main

import (
	"context"
	"database/sql"
	"encoding/xml"
	"fmt"
	"html"
	"io"
	"log"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	habrRSSURL       = "https://habr.com/ru/rss/articles/?fl=1"
	habrRSSMaxBytes  = 2 << 20
	habrArticleLimit = 360
)

var htmlTags = regexp.MustCompile(`<[^>]*>`)

type habrRSS struct {
	Channel struct {
		Items []habrRSSItem `xml:"item"`
	} `xml:"channel"`
}

type habrRSSItem struct {
	Title       string   `xml:"title"`
	Link        string   `xml:"link"`
	GUID        string   `xml:"guid"`
	Description string   `xml:"description"`
	Categories  []string `xml:"category"`
}

type habrArticle struct {
	category string
	title    string
	body     string
	tags     []string
	url      string
}

func startHabrArticleSync(db *sql.DB) {
	go func() {
		sync := func() {
			ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			if err := syncHabrArticles(ctx, db, &http.Client{Timeout: 20 * time.Second}, habrRSSURL); err != nil {
				log.Printf("sync Habr knowledge articles: %v", err)
			}
		}

		sync()
		ticker := time.NewTicker(24 * time.Hour)
		defer ticker.Stop()
		for range ticker.C {
			sync()
		}
	}()
}

func syncHabrArticles(ctx context.Context, db *sql.DB, client *http.Client, feedURL string) error {
	articles, err := fetchHabrArticles(ctx, client, feedURL)
	if err != nil {
		return err
	}
	for _, article := range articles {
		if _, err := db.ExecContext(ctx, `
			INSERT INTO simulation_articles(category,title,body,tags,source_name,source_url)
			VALUES($1,$2,$3,$4,'Хабр',$5)
			ON CONFLICT(title) DO UPDATE
			SET category=EXCLUDED.category, body=EXCLUDED.body, tags=EXCLUDED.tags, source_name=EXCLUDED.source_name, source_url=EXCLUDED.source_url
			WHERE simulation_articles.source_name='Хабр'`,
			article.category, article.title, article.body, article.tags, article.url,
		); err != nil {
			return fmt.Errorf("save article %q: %w", article.title, err)
		}
	}
	return nil
}

func fetchHabrArticles(ctx context.Context, client *http.Client, feedURL string) ([]habrArticle, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, feedURL, nil)
	if err != nil {
		return nil, fmt.Errorf("create RSS request: %w", err)
	}
	req.Header.Set("User-Agent", "Jobly/1.0 (knowledge feed)")

	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request RSS feed: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("RSS feed returned HTTP %d", resp.StatusCode)
	}

	data, err := io.ReadAll(io.LimitReader(resp.Body, habrRSSMaxBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read RSS feed: %w", err)
	}
	if len(data) > habrRSSMaxBytes {
		return nil, fmt.Errorf("RSS feed exceeds %d bytes", habrRSSMaxBytes)
	}

	var feed habrRSS
	if err := xml.Unmarshal(data, &feed); err != nil {
		return nil, fmt.Errorf("parse RSS feed: %w", err)
	}

	articles := make([]habrArticle, 0)
	for _, item := range feed.Channel.Items {
		article, ok := makeHabrArticle(item)
		if ok {
			articles = append(articles, article)
		}
	}
	return articles, nil
}

func makeHabrArticle(item habrRSSItem) (habrArticle, bool) {
	title := cleanFeedText(item.Title)
	body := truncateRunes(cleanFeedText(item.Description), habrArticleLimit)
	categories := cleanCategories(item.Categories)
	searchable := strings.ToLower(strings.Join(append([]string{title, body}, categories...), " "))
	careerTitle := strings.Contains(strings.ToLower(title), "карьер")
	if title == "" || (!isCareerRelated(searchable) && !careerTitle) || !isITRelated(searchable) {
		return habrArticle{}, false
	}

	articleURL, ok := canonicalHabrURL(item.GUID)
	if !ok {
		articleURL, ok = canonicalHabrURL(item.Link)
	}
	if !ok {
		return habrArticle{}, false
	}

	return habrArticle{
		category: habrCategory(searchable),
		title:    title,
		body:     body,
		tags:     habrTags(searchable),
		url:      articleURL,
	}, true
}

func canonicalHabrURL(raw string) (string, bool) {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed.Scheme != "https" {
		return "", false
	}
	host := strings.ToLower(parsed.Hostname())
	if host != "habr.com" && !strings.HasSuffix(host, ".habr.com") {
		return "", false
	}
	parsed.RawQuery = ""
	parsed.Fragment = ""
	return parsed.String(), true
}

func cleanFeedText(value string) string {
	value = htmlTags.ReplaceAllString(value, " ")
	value = html.UnescapeString(value)
	return strings.Join(strings.Fields(value), " ")
}

func cleanCategories(categories []string) []string {
	cleaned := make([]string, 0, len(categories))
	for _, category := range categories {
		if value := cleanFeedText(category); value != "" {
			cleaned = append(cleaned, value)
		}
	}
	return cleaned
}

func truncateRunes(value string, limit int) string {
	if utf8.RuneCountInString(value) <= limit {
		return value
	}
	runes := []rune(value)
	return strings.TrimSpace(string(runes[:limit])) + "…"
}

func isCareerRelated(value string) bool {
	return containsAny(value,
		"стажир", "ваканси", "резюм", "рекрут", "собеседован", "интервью",
		"отклик", "поиск работ", "трудоустрой", "найм", "junior", "джун",
	)
}

func isITRelated(value string) bool {
	return containsToken(value, "it", "qa", "java") || containsAny(value,
		"айти", "разработ", "программи", "программирован",
		"backend", "бэкенд", "frontend", "фронтенд", "python", "golang",
		"javascript", "typescript", "devops", "тестирован", "sql",
		"баз данных", "инженер", "код", "data ", "аналитик данных", "техническ",
	)
}

func habrCategory(value string) string {
	switch {
	case containsAny(value, "стажир"):
		return "Стажировка"
	case containsAny(value, "резюм"):
		return "Резюме"
	case containsAny(value, "рекрут", "найм"):
		return "Рекрутинг"
	case containsAny(value, "собеседован", "интервью"):
		return "Собеседование"
	default:
		return "Поиск работы"
	}
}

func habrTags(value string) []string {
	candidates := []struct {
		tag   string
		terms []string
	}{
		{"backend", []string{"backend", "бэкенд", "серверн"}},
		{"frontend", []string{"frontend", "фронтенд"}},
		{"python", []string{"python", "питон"}},
		{"go", []string{"golang", "go-разработ"}},
		{"javascript", []string{"javascript", "typescript"}},
		{"devops", []string{"devops"}},
		{"qa", []string{"qa ", "тестирован"}},
		{"sql", []string{"sql", "баз данных"}},
		{"резюме", []string{"резюм"}},
		{"собеседование", []string{"собеседован", "интервью"}},
		{"стажировка", []string{"стажир"}},
		{"рекрутинг", []string{"рекрут", "найм"}},
		{"поиск работы", []string{"ваканси", "отклик", "поиск работ", "трудоустрой"}},
	}

	tags := make([]string, 0, 5)
	if containsToken(value, "java") {
		tags = append(tags, "java")
	}
	for _, candidate := range candidates {
		if containsAny(value, candidate.terms...) {
			tags = append(tags, candidate.tag)
		}
		if len(tags) == 5 {
			break
		}
	}
	return tags
}

func containsAny(value string, terms ...string) bool {
	for _, term := range terms {
		if strings.Contains(value, term) {
			return true
		}
	}
	return false
}

func containsExact(values []string, value string) bool {
	for _, existing := range values {
		if existing == value {
			return true
		}
	}
	return false
}

func containsToken(value string, tokens ...string) bool {
	for _, field := range strings.FieldsFunc(value, func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsNumber(r)
	}) {
		for _, token := range tokens {
			if strings.EqualFold(field, token) {
				return true
			}
		}
	}
	return false
}
