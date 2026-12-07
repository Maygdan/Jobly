package main

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

type hhSearchResponse struct { Items []hhVacancy `json:"items"` }
type hhVacancy struct {
	ID string `json:"id"`
	Name string `json:"name"`
	AlternateURL string `json:"alternate_url"`
	PublishedAt string `json:"published_at"`
	Employer struct { Name string `json:"name"` } `json:"employer"`
	Area struct { Name string `json:"name"` } `json:"area"`
	Salary *struct { From *float64 `json:"from"`; To *float64 `json:"to"`; Currency string `json:"currency"` } `json:"salary"`
	Schedule struct { ID string `json:"id"` } `json:"schedule"`
	Employment struct { ID string `json:"id"` } `json:"employment"`
	Snippet struct { Requirement string `json:"requirement"`; Responsibility string `json:"responsibility"` } `json:"snippet"`
}

// The importer is opt-in. HH_API_USER_AGENT must identify the application and
// provide an operator contact before the process makes external requests.
func startHHSyncLoop(db *sql.DB) {
	userAgent := strings.TrimSpace(os.Getenv("HH_API_USER_AGENT"))
	if userAgent == "" { log.Printf("HH importer disabled: set HH_API_USER_AGENT to enable it"); return }
	queries := []string{"frontend developer React", "backend developer", "QA engineer", "IT стажёр"}
	if configured := strings.TrimSpace(os.Getenv("HH_PARSER_QUERIES")); configured != "" { queries = strings.Split(configured, "|") }
	go func() {
		client := &http.Client{Timeout: 15 * time.Second}
		for {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
			if err := syncHHVacancies(ctx, db, client, userAgent, queries); err != nil { log.Printf("HH sync failed: %v", err) }
			cancel()
			time.Sleep(24 * time.Hour)
		}
	}()
}

func syncHHVacancies(ctx context.Context, db *sql.DB, client *http.Client, userAgent string, queries []string) error {
	var sourceID int64
	err := db.QueryRowContext(ctx, `SELECT id FROM sources WHERE name='HeadHunter' ORDER BY id LIMIT 1`).Scan(&sourceID)
	if err == sql.ErrNoRows { err = db.QueryRowContext(ctx, `INSERT INTO sources(name,kind,base_url,is_active) VALUES('HeadHunter','aggregator','https://hh.ru',true) RETURNING id`).Scan(&sourceID) }
	if err != nil { return fmt.Errorf("prepare source: %w", err) }
	var runID int64
	if err := db.QueryRowContext(ctx, `INSERT INTO parsing_runs(source_id,status) VALUES($1,'running') RETURNING id`, sourceID).Scan(&runID); err != nil { return fmt.Errorf("start parsing run: %w", err) }
	found, inserted, updated := 0, 0, 0
	finish := func(runErr error) error {
		status := "success"; var errorText any
		if runErr != nil { status = "failed"; errorText = runErr.Error() }
		_, err := db.ExecContext(ctx, `UPDATE parsing_runs SET status=$2,finished_at=now(),found_count=$3,new_count=$4,updated_count=$5,error=$6 WHERE id=$1`, runID,status,found,inserted,updated,errorText)
		if err != nil { return fmt.Errorf("finish parsing run: %w",err) }; return runErr
	}

	for _, query := range queries {
		query = strings.TrimSpace(query); if query == "" { continue }
		endpoint := "https://api.hh.ru/vacancies?" + url.Values{"text": {query}, "per_page": {"50"}, "page": {"0"}, "area": {"113"}, "order_by": {"publication_time"}}.Encode()
		req, err := http.NewRequestWithContext(ctx,http.MethodGet,endpoint,nil); if err != nil { return finish(err) }
		req.Header.Set("User-Agent",userAgent); req.Header.Set("Accept","application/json")
		resp, err := client.Do(req); if err != nil { return finish(err) }
		if resp.StatusCode != http.StatusOK { resp.Body.Close(); return finish(fmt.Errorf("HH API returned %s",resp.Status)) }
		var result hhSearchResponse
		decodeErr := json.NewDecoder(resp.Body).Decode(&result); resp.Body.Close(); if decodeErr != nil { return finish(decodeErr) }
		for _, item := range result.Items {
			found++
			wasNew, err := storeHHVacancy(ctx,db,sourceID,runID,item); if err != nil { log.Printf("skip HH vacancy %s: %v",item.ID,err); continue }
			if wasNew { inserted++ } else { updated++ }
		}
	}
	return finish(nil)
}

func storeHHVacancy(ctx context.Context, db *sql.DB, sourceID, runID int64, item hhVacancy) (bool,error) {
	if item.ID == "" || item.Name == "" || item.Employer.Name == "" || item.AlternateURL == "" { return false,fmt.Errorf("missing required vacancy fields") }
	var companyID int64
	err := db.QueryRowContext(ctx, `SELECT id FROM companies WHERE name=$1 ORDER BY id LIMIT 1`,item.Employer.Name).Scan(&companyID)
	if err == sql.ErrNoRows { err = db.QueryRowContext(ctx, `INSERT INTO companies(name) VALUES($1) RETURNING id`,item.Employer.Name).Scan(&companyID) }
	if err != nil { return false,fmt.Errorf("save company: %w",err) }
	kind := "job"; if item.Employment.ID == "probation" { kind = "internship" }
	var location, currency, publishedAt any
	if item.Area.Name != "" { location = item.Area.Name }
	var salaryFrom, salaryTo *float64
	if item.Salary != nil { salaryFrom=item.Salary.From; salaryTo=item.Salary.To; if item.Salary.Currency != "" { currency=item.Salary.Currency } }
	if item.PublishedAt != "" { parsed,err:=time.Parse(time.RFC3339,item.PublishedAt); if err!=nil { parsed,err=time.Parse("2006-01-02T15:04:05-0700",item.PublishedAt) }; if err==nil { publishedAt=parsed } }
	remote := item.Schedule.ID == "remote"
	description := strings.TrimSpace(item.Snippet.Responsibility); if description == "" { description = item.Name }
	requirements := strings.TrimSpace(item.Snippet.Requirement)
	contentHash := sha256.Sum256([]byte(item.Name+"\n"+description+"\n"+requirements))
	var existingID int64
	err = db.QueryRowContext(ctx,`SELECT id FROM vacancies WHERE source_id=$1 AND external_id=$2`,sourceID,item.ID).Scan(&existingID)
	wasNew := err == sql.ErrNoRows
	if err != nil && err != sql.ErrNoRows { return false,err }
	_,err=db.ExecContext(ctx,`INSERT INTO vacancies(source_id,company_id,parsing_run_id,external_id,kind,title,description,requirements,salary_from,salary_to,currency,location,remote,url,status,content_hash,published_at)
		VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'active',$15,$16)
		ON CONFLICT(source_id,external_id) DO UPDATE SET company_id=EXCLUDED.company_id,parsing_run_id=EXCLUDED.parsing_run_id,kind=EXCLUDED.kind,title=EXCLUDED.title,description=EXCLUDED.description,requirements=EXCLUDED.requirements,salary_from=EXCLUDED.salary_from,salary_to=EXCLUDED.salary_to,currency=EXCLUDED.currency,location=EXCLUDED.location,remote=EXCLUDED.remote,url=EXCLUDED.url,content_hash=EXCLUDED.content_hash,published_at=EXCLUDED.published_at,status='active'`,sourceID,companyID,runID,item.ID,kind,item.Name,description,nullable(requirements),salaryFrom,salaryTo,currency,location,remote,item.AlternateURL,hex.EncodeToString(contentHash[:]),publishedAt)
	return wasNew,err
}

func nullable(value string) any { if value == "" { return nil }; return value }
