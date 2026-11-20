package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strconv"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

type server struct{ db *sql.DB }

type vacancy struct {
	ID          int64      `json:"id"`
	Title       string     `json:"title"`
	Company     string     `json:"company"`
	Location    *string    `json:"location,omitempty"`
	SalaryFrom  *float64   `json:"salaryFrom,omitempty"`
	SalaryTo    *float64   `json:"salaryTo,omitempty"`
	Currency    *string    `json:"currency,omitempty"`
	Remote      *bool      `json:"remote,omitempty"`
	URL         string     `json:"url"`
	PublishedAt *time.Time `json:"publishedAt,omitempty"`
}

func main() {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "postgres://jobly:jobly@localhost:5432/jobly?sslmode=disable"
	}
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		log.Fatalf("database connection failed: %v", err)
	}

	s := &server{db: db}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/health", s.health)
	mux.HandleFunc("GET /api/v1/vacancies", s.listVacancies)
	addr := os.Getenv("HTTP_ADDR")
	if addr == "" {
		addr = ":8080"
	}
	log.Printf("Jobly API listening on %s", addr)
	log.Fatal(http.ListenAndServe(addr, mux))
}

func (s *server) health(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := s.db.PingContext(ctx); err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "database unavailable"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "database": "ok"})
}

func (s *server) listVacancies(w http.ResponseWriter, r *http.Request) {
	limit := 20
	if raw := r.URL.Query().Get("limit"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > 100 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "limit must be between 1 and 100"})
			return
		}
		limit = parsed
	}
	rows, err := s.db.QueryContext(r.Context(), `
		SELECT v.id, v.title, c.name, v.location, v.salary_from, v.salary_to,
		       v.currency, v.remote, v.url, v.published_at
		FROM vacancies v
		JOIN companies c ON c.id = v.company_id
		WHERE v.status = 'active'
		ORDER BY v.published_at DESC NULLS LAST, v.id DESC
		LIMIT $1`, limit)
	if err != nil {
		log.Printf("list vacancies: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load vacancies"})
		return
	}
	defer rows.Close()
	items := make([]vacancy, 0)
	for rows.Next() {
		var item vacancy
		if err := rows.Scan(&item.ID, &item.Title, &item.Company, &item.Location,
			&item.SalaryFrom, &item.SalaryTo, &item.Currency, &item.Remote,
			&item.URL, &item.PublishedAt); err != nil {
			log.Printf("scan vacancy: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not read vacancies"})
			return
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil && !errors.Is(err, context.Canceled) {
		log.Printf("iterate vacancies: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not read vacancies"})
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
