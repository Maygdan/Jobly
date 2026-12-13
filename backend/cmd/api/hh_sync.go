package main

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

const (
	hhAPIBase       = "https://api.hh.ru"
	hhRussiaAreaID  = "113"
	hhITCategoryID  = "11"
	hhPageSize      = 100
	hhMaxSearchPage = 20 // HH limits vacancy search depth to 2,000 results.
)

type hhSearchResponse struct {
	Found int         `json:"found"`
	Pages int         `json:"pages"`
	Items []hhVacancy `json:"items"`
}

type hhAPIError struct {
	RequestID   string `json:"request_id"`
	Description string `json:"description"`
	OAuthError  string `json:"oauth_error"`
	Errors      []struct {
		Type  string `json:"type"`
		Value string `json:"value"`
	} `json:"errors"`
}

type hhProfessionalRoles struct {
	Categories []struct {
		ID    string `json:"id"`
		Roles []struct {
			ID               string `json:"id"`
			SearchDeprecated bool   `json:"search_deprecated"`
		} `json:"roles"`
	} `json:"categories"`
}

type hhSalaryRange struct {
	From     *float64 `json:"from"`
	To       *float64 `json:"to"`
	Currency string   `json:"currency"`
}

type hhVacancy struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	AlternateURL string `json:"alternate_url"`
	PublishedAt  string `json:"published_at"`
	Employer     struct {
		Name     string            `json:"name"`
		LogoURLs map[string]string `json:"logo_urls"`
	} `json:"employer"`
	Area struct {
		Name string `json:"name"`
	} `json:"area"`
	SalaryRange *hhSalaryRange `json:"salary_range"`
	Salary      *hhSalaryRange `json:"salary"` // Legacy response shape.
	Schedule    struct {
		ID string `json:"id"`
	} `json:"schedule"`
	Employment struct {
		ID string `json:"id"`
	} `json:"employment"`
	EmploymentForm struct {
		ID string `json:"id"`
	} `json:"employment_form"`
	Experience struct {
		ID string `json:"id"`
	} `json:"experience"`
	Internship bool            `json:"internship"`
	WorkFormat json.RawMessage `json:"work_format"`
	Snippet    struct {
		Requirement    string `json:"requirement"`
		Responsibility string `json:"responsibility"`
	} `json:"snippet"`
	ProfessionalRoles []struct {
		ID string `json:"id"`
	} `json:"professional_roles"`
}

// The importer is opt-in. It requires an application access token and an
// identifying User-Agent with an operator contact.
func startHHSyncLoop(db *sql.DB) {
	userAgent := strings.TrimSpace(os.Getenv("HH_API_USER_AGENT"))
	appToken := strings.TrimSpace(os.Getenv("HH_APP_TOKEN"))
	if userAgent == "" || appToken == "" {
		log.Printf("HH importer disabled: set HH_APP_TOKEN and HH_API_USER_AGENT to enable it")
		return
	}
	if strings.TrimSpace(os.Getenv("HH_PARSER_QUERIES")) != "" {
		log.Printf("HH_PARSER_QUERIES is ignored: vacancies are now selected by the official IT professional-role directory")
	}
	go func() {
		client := &http.Client{Timeout: 20 * time.Second}
		for {
			ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
			if err := syncHHVacancies(ctx, db, client, userAgent, appToken); err != nil {
				log.Printf("HH sync failed: %v", err)
			}
			cancel()
			time.Sleep(24 * time.Hour)
		}
	}()
}

func syncHHVacancies(ctx context.Context, db *sql.DB, client *http.Client, userAgent, appToken string) error {
	roles, err := fetchHHITRoleIDs(ctx, client, userAgent, appToken)
	if err != nil {
		return err
	}
	if len(roles) == 0 {
		return fmt.Errorf("HH professional-role directory returned no active IT roles")
	}

	var sourceID int64
	err = db.QueryRowContext(ctx, `SELECT id FROM sources WHERE name='HeadHunter' ORDER BY id LIMIT 1`).Scan(&sourceID)
	if err == sql.ErrNoRows {
		err = db.QueryRowContext(ctx, `INSERT INTO sources(name,kind,base_url,is_active) VALUES('HeadHunter','aggregator','https://hh.ru',true) RETURNING id`).Scan(&sourceID)
	}
	if err != nil {
		return fmt.Errorf("prepare source: %w", err)
	}
	var runID int64
	if err := db.QueryRowContext(ctx, `INSERT INTO parsing_runs(source_id,status) VALUES($1,'running') RETURNING id`, sourceID).Scan(&runID); err != nil {
		return fmt.Errorf("start parsing run: %w", err)
	}
	found, inserted, updated := 0, 0, 0
	finish := func(runErr error) error {
		status := "success"
		var errorText any
		if runErr != nil {
			status, errorText = "failed", runErr.Error()
		}
		_, err := db.ExecContext(ctx, `UPDATE parsing_runs SET status=$2,finished_at=now(),found_count=$3,new_count=$4,updated_count=$5,error=$6 WHERE id=$1`, runID, status, found, inserted, updated, errorText)
		if err != nil {
			return fmt.Errorf("finish parsing run: %w", err)
		}
		return runErr
	}

	params := url.Values{
		"area":     {hhRussiaAreaID},
		"per_page": {strconv.Itoa(hhPageSize)},
		"order_by": {"publication_time"},
	}
	for _, roleID := range roles {
		params.Add("professional_role", roleID)
	}
	pageCount := 1
	for page := 0; page < pageCount && page < hhMaxSearchPage; page++ {
		params.Set("page", strconv.Itoa(page))
		endpoint := hhAPIBase + "/vacancies?" + params.Encode()
		result, err := fetchHHVacancyPage(ctx, client, endpoint, userAgent, appToken)
		if err != nil {
			return finish(err)
		}
		if page == 0 {
			pageCount = result.Pages
			if pageCount < 1 {
				pageCount = 1
			}
			if pageCount > hhMaxSearchPage {
				log.Printf("HH has %d matching IT vacancies; importing the newest %d due to the API search-depth limit", result.Found, hhMaxSearchPage*hhPageSize)
				pageCount = hhMaxSearchPage
			}
		}
		for _, item := range result.Items {
			if !hhVacancyIsRelevantIT(item) {
				continue
			}
			found++
			wasNew, err := storeHHVacancy(ctx, db, sourceID, runID, item)
			if err != nil {
				log.Printf("skip HH vacancy %s: %v", item.ID, err)
				continue
			}
			if wasNew {
				inserted++
			} else {
				updated++
			}
		}
		if page+1 < pageCount {
			timer := time.NewTimer(250 * time.Millisecond)
			select {
			case <-ctx.Done():
				timer.Stop()
				return finish(ctx.Err())
			case <-timer.C:
			}
		}
	}
	if found > 0 {
		if _, err := db.ExecContext(ctx, `UPDATE vacancies SET status='archived' WHERE source_id=$1 AND status='active' AND parsing_run_id IS DISTINCT FROM $2`, sourceID, runID); err != nil {
			return finish(fmt.Errorf("archive vacancies missing from the successful HH refresh: %w", err))
		}
	}
	log.Printf("HH sync completed: %d IT vacancies fetched across Russia (%d new, %d updated)", found, inserted, updated)
	return finish(nil)
}

func fetchHHITRoleIDs(ctx context.Context, client *http.Client, userAgent, appToken string) ([]string, error) {
	endpoint := hhAPIBase + "/professional_roles"
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	setHHHeaders(req, userAgent, appToken)
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("load HH professional roles: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, hhResponseError(resp)
	}
	var directory hhProfessionalRoles
	if err := json.NewDecoder(resp.Body).Decode(&directory); err != nil {
		return nil, fmt.Errorf("decode HH professional roles: %w", err)
	}
	var ids []string
	for _, category := range directory.Categories {
		if category.ID != hhITCategoryID {
			continue
		}
		for _, role := range category.Roles {
			// HH places broad retail/creative designers in this category too;
			// exclude that role so non-IT seller listings do not leak into Jobly.
			if role.ID != "" && role.ID != "34" && !role.SearchDeprecated {
				ids = append(ids, role.ID)
			}
		}
	}
	return ids, nil
}

func fetchHHVacancyPage(ctx context.Context, client *http.Client, endpoint, userAgent, appToken string) (hhSearchResponse, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return hhSearchResponse{}, err
	}
	setHHHeaders(req, userAgent, appToken)
	resp, err := client.Do(req)
	if err != nil {
		return hhSearchResponse{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return hhSearchResponse{}, hhResponseError(resp)
	}
	var result hhSearchResponse
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return hhSearchResponse{}, fmt.Errorf("decode HH vacancy page: %w", err)
	}
	return result, nil
}

func setHHHeaders(req *http.Request, userAgent, appToken string) {
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Authorization", "Bearer "+appToken)
	req.Header.Set("Accept", "application/json")
}

func hhResponseError(resp *http.Response) error {
	var apiErr hhAPIError
	if err := json.NewDecoder(io.LimitReader(resp.Body, 64*1024)).Decode(&apiErr); err == nil {
		return fmt.Errorf("HH API returned %s (request_id=%q, description=%q, oauth_error=%q, errors=%+v)", resp.Status, apiErr.RequestID, apiErr.Description, apiErr.OAuthError, apiErr.Errors)
	}
	return fmt.Errorf("HH API returned %s (request_id=%q, content_type=%q; response was not a JSON error)", resp.Status, resp.Header.Get("X-Request-Id"), resp.Header.Get("Content-Type"))
}

func storeHHVacancy(ctx context.Context, db *sql.DB, sourceID, runID int64, item hhVacancy) (bool, error) {
	if item.ID == "" || item.Name == "" || item.Employer.Name == "" || item.AlternateURL == "" {
		return false, fmt.Errorf("missing required vacancy fields")
	}
	var companyID int64
	err := db.QueryRowContext(ctx, `SELECT id FROM companies WHERE name=$1 ORDER BY id LIMIT 1`, item.Employer.Name).Scan(&companyID)
	logoURL := hhEmployerLogo(item.Employer.LogoURLs)
	if err == sql.ErrNoRows {
		err = db.QueryRowContext(ctx, `INSERT INTO companies(name,logo_url) VALUES($1,NULLIF($2,'')) RETURNING id`, item.Employer.Name, logoURL).Scan(&companyID)
	} else if err == nil && logoURL != "" {
		_, err = db.ExecContext(ctx, `UPDATE companies SET logo_url=COALESCE(NULLIF($1,''),logo_url) WHERE id=$2`, logoURL, companyID)
	}
	if err != nil {
		return false, fmt.Errorf("save company: %w", err)
	}

	kind := "job"
	if item.Internship || item.Employment.ID == "probation" {
		kind = "internship"
	}
	salary := item.SalaryRange
	if salary == nil {
		salary = item.Salary
	}
	var location, currency, publishedAt any
	if item.Area.Name != "" {
		location = item.Area.Name
	}
	var salaryFrom, salaryTo *float64
	if salary != nil {
		salaryFrom, salaryTo = salary.From, salary.To
		if salary.Currency != "" {
			currency = salary.Currency
		}
	}
	if item.PublishedAt != "" {
		parsed, err := time.Parse(time.RFC3339, item.PublishedAt)
		if err != nil {
			parsed, err = time.Parse("2006-01-02T15:04:05-0700", item.PublishedAt)
		}
		if err == nil {
			publishedAt = parsed
		}
	}
	remote := hhVacancyIsRemote(item.WorkFormat) || item.Schedule.ID == "remote"
	description := strings.TrimSpace(item.Snippet.Responsibility)
	if description == "" {
		description = item.Name
	}
	requirements := strings.TrimSpace(item.Snippet.Requirement)
	contentHash := sha256.Sum256([]byte(item.Name + "\n" + description + "\n" + requirements))
	var existingID int64
	err = db.QueryRowContext(ctx, `SELECT id FROM vacancies WHERE source_id=$1 AND external_id=$2`, sourceID, item.ID).Scan(&existingID)
	wasNew := err == sql.ErrNoRows
	if err != nil && err != sql.ErrNoRows {
		return false, err
	}
	employmentForm := item.EmploymentForm.ID
	if employmentForm == "" {
		employmentForm = item.Employment.ID
	}
	_, err = db.ExecContext(ctx, `INSERT INTO vacancies(source_id,company_id,parsing_run_id,external_id,kind,title,description,requirements,salary_from,salary_to,currency,location,remote,experience,employment_form,url,status,content_hash,published_at)
		VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'active',$17,$18)
		ON CONFLICT(source_id,external_id) DO UPDATE SET company_id=EXCLUDED.company_id,parsing_run_id=EXCLUDED.parsing_run_id,kind=EXCLUDED.kind,title=EXCLUDED.title,description=EXCLUDED.description,requirements=EXCLUDED.requirements,salary_from=EXCLUDED.salary_from,salary_to=EXCLUDED.salary_to,currency=EXCLUDED.currency,location=EXCLUDED.location,remote=EXCLUDED.remote,experience=EXCLUDED.experience,employment_form=EXCLUDED.employment_form,url=EXCLUDED.url,content_hash=EXCLUDED.content_hash,published_at=EXCLUDED.published_at,status='active'`, sourceID, companyID, runID, item.ID, kind, item.Name, description, nullable(requirements), salaryFrom, salaryTo, currency, location, remote, nullable(item.Experience.ID), nullable(employmentForm), item.AlternateURL, hex.EncodeToString(contentHash[:]), publishedAt)
	return wasNew, err
}

func hhEmployerLogo(logoURLs map[string]string) string {
	for _, key := range []string{"90", "240", "original"} {
		if candidate := strings.TrimSpace(logoURLs[key]); candidate != "" {
			parsed, err := url.Parse(candidate)
			if err == nil && parsed.Scheme == "https" && (parsed.Host == "hh.ru" || parsed.Host == "hhcdn.ru" || strings.HasSuffix(parsed.Host, ".hh.ru") || strings.HasSuffix(parsed.Host, ".hhcdn.ru")) {
				return candidate
			}
		}
	}
	return ""
}

func hhVacancyIsRemote(raw json.RawMessage) bool {
	type workFormat struct {
		ID string `json:"id"`
	}
	var formats []workFormat
	if err := json.Unmarshal(raw, &formats); err == nil {
		for _, format := range formats {
			if strings.EqualFold(format.ID, "remote") {
				return true
			}
		}
		return false
	}
	var format workFormat
	return json.Unmarshal(raw, &format) == nil && strings.EqualFold(format.ID, "remote")
}

func hhVacancyIsRelevantIT(item hhVacancy) bool {
	hasProjectManagerRole, hasSpecificITRole := false, false
	for _, role := range item.ProfessionalRoles {
		if role.ID == "107" {
			hasProjectManagerRole = true
		} else if role.ID != "34" {
			hasSpecificITRole = true
		}
	}
	if !hasProjectManagerRole || hasSpecificITRole {
		return true
	}
	// HH's generic project-manager role also contains unrelated fields such as
	// construction. Keep these listings only when the title/snippet signals IT.
	text := strings.ToLower(item.Name + " " + item.Snippet.Requirement + " " + item.Snippet.Responsibility)
	for _, marker := range []string{"it", "ит", "информацион", "технолог", "разработ", "программ", "software", "developer", "цифров", "техническ", "систем", "devops", "sql", "data", " api", "saas", "веб", "мобильн", "автоматизац", "инфраструктур", "scrum", "agile"} {
		if strings.Contains(text, marker) {
			return true
		}
	}
	return false
}

func nullable(value string) any {
	if value == "" {
		return nil
	}
	return value
}
