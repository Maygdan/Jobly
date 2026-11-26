package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
)

type vacancy struct {
	ID           int64      `json:"id"`
	Title        string     `json:"title"`
	Company      string     `json:"company"`
	Location     *string    `json:"location,omitempty"`
	SalaryFrom   *float64   `json:"salaryFrom,omitempty"`
	SalaryTo     *float64   `json:"salaryTo,omitempty"`
	Currency     *string    `json:"currency,omitempty"`
	Remote       *bool      `json:"remote,omitempty"`
	URL          string     `json:"url"`
	PublishedAt  *time.Time `json:"publishedAt,omitempty"`
	Kind         string     `json:"kind"`
	Description  *string    `json:"description,omitempty"`
	Requirements *string    `json:"requirements,omitempty"`
}

func (s *server) listVacancies(w http.ResponseWriter, r *http.Request) {
	limit := 100
	if raw := r.URL.Query().Get("limit"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > 100 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "limit must be between 1 and 100"})
			return
		}
		limit = parsed
	}

	queryText := strings.TrimSpace(r.URL.Query().Get("q"))
	kind := r.URL.Query().Get("kind")
	if kind != "" && kind != "job" && kind != "internship" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "kind must be job or internship"})
		return
	}
	location := strings.TrimSpace(r.URL.Query().Get("location"))
	remote := r.URL.Query().Get("remote") == "true"

	order := "v.published_at DESC NULLS LAST, v.id DESC"
	switch r.URL.Query().Get("sort") {
	case "salary_asc":
		order = "v.salary_from ASC NULLS LAST, v.id DESC"
	case "salary_desc":
		order = "v.salary_to DESC NULLS LAST, v.id DESC"
	}

	query := `
		SELECT v.id, v.title, c.name, v.location, v.salary_from, v.salary_to,
		       v.currency, v.remote, v.url, v.published_at, v.kind, v.description, v.requirements
		FROM vacancies v
		JOIN companies c ON c.id = v.company_id
		WHERE v.status = 'active'
		AND ($1 = '' OR (v.title || ' ' || c.name || ' ' || COALESCE(v.location,'') || ' ' || COALESCE(v.description,'') || ' ' || COALESCE(v.requirements,'')) ILIKE '%' || $1 || '%')
		AND ($2 = '' OR v.kind = $2)
		AND ($3 = '' OR COALESCE(v.location,'') ILIKE '%' || $3 || '%')
		AND (NOT $4 OR v.remote = true)
		ORDER BY ` + order + ` LIMIT $5`
	rows, err := s.db.QueryContext(r.Context(), query, queryText, kind, location, remote, limit)
	if err != nil {
		log.Printf("list vacancies: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not load vacancies"})
		return
	}
	defer rows.Close()

	items := make([]vacancy, 0)
	for rows.Next() {
		var item vacancy
		if err := rows.Scan(
			&item.ID,
			&item.Title,
			&item.Company,
			&item.Location,
			&item.SalaryFrom,
			&item.SalaryTo,
			&item.Currency,
			&item.Remote,
			&item.URL,
			&item.PublishedAt,
			&item.Kind,
			&item.Description,
			&item.Requirements,
		); err != nil {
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
