package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestFetchHabrArticlesFiltersForITCareerContent(t *testing.T) {
	feed := `<?xml version="1.0"?>
		<rss version="2.0"><channel>
			<item>
				<title><![CDATA[Как подготовить Java-резюме для стажировки]]></title>
				<guid>https://habr.com/ru/articles/123/?utm_source=rss</guid>
				<link>https://habr.com/ru/articles/123/</link>
				<description><![CDATA[<p>Покажите <strong>проект</strong> и вклад в командную разработку.</p>]]></description>
				<category><![CDATA[Java]]></category>
				<category><![CDATA[Карьера]]></category>
			</item>
			<item>
				<title><![CDATA[Как выбрать туристический рюкзак]]></title>
				<guid>https://habr.com/ru/articles/124/</guid>
				<description><![CDATA[Небольшое описание без связи с IT и работой.]]></description>
			</item>
			<item>
				<title><![CDATA[Резюме backend-разработчика]]></title>
				<guid>https://example.com/articles/125/</guid>
				<description><![CDATA[Что указать в опыте и навыках.]]></description>
			</item>
		</channel></rss>`

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("User-Agent") == "" {
			t.Error("RSS request should set a User-Agent")
		}
		_, _ = w.Write([]byte(feed))
	}))
	defer server.Close()

	articles, err := fetchHabrArticles(context.Background(), server.Client(), server.URL)
	if err != nil {
		t.Fatalf("fetchHabrArticles() error = %v", err)
	}
	if len(articles) != 1 {
		t.Fatalf("got %d articles, want 1", len(articles))
	}

	got := articles[0]
	if got.category != "Стажировка" {
		t.Errorf("category = %q, want Стажировка", got.category)
	}
	if got.url != "https://habr.com/ru/articles/123/" {
		t.Errorf("url = %q, want canonical Habr URL", got.url)
	}
	if strings.Contains(got.body, "<") || !strings.Contains(got.body, "проект") {
		t.Errorf("body was not converted to plain text: %q", got.body)
	}
	if !containsExact(got.tags, "java") || !containsExact(got.tags, "резюме") || !containsExact(got.tags, "стажировка") {
		t.Errorf("tags = %v, missing expected topics", got.tags)
	}
}

func TestMakeHabrArticleRequiresBothCareerAndITRelevance(t *testing.T) {
	cases := []struct {
		name string
		item habrRSSItem
		want bool
	}{
		{
			name: "IT article without career topic",
			item: habrRSSItem{Title: "Новый Java-фреймворк", Description: "Автор начинает профессиональную карьеру в разработке.", GUID: "https://habr.com/ru/articles/1/"},
		},
		{
			name: "career article without IT topic",
			item: habrRSSItem{Title: "Как составить резюме", GUID: "https://habr.com/ru/articles/2/"},
		},
		{
			name: "backend recruiting article",
			item: habrRSSItem{Title: "Как рекрутеры ищут backend-разработчиков", GUID: "https://habr.com/ru/articles/3/"},
			want: true,
		},
	}

	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			_, got := makeHabrArticle(test.item)
			if got != test.want {
				t.Errorf("makeHabrArticle() accepted = %t, want %t", got, test.want)
			}
		})
	}
}

func TestHabrTagsDoNotConfuseJavaScriptWithJava(t *testing.T) {
	tags := habrTags("резюме javascript разработчика")
	if containsExact(tags, "java") {
		t.Fatalf("JavaScript article received java tag: %v", tags)
	}
	if !containsExact(tags, "javascript") {
		t.Fatalf("JavaScript tag missing: %v", tags)
	}
}
