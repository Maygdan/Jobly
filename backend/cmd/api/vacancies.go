package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
)

type vacancy struct {
	ID             int64      `json:"id"`
	Title          string     `json:"title"`
	Company        string     `json:"company"`
	CompanyLogoURL string     `json:"companyLogoUrl,omitempty"`
	Saved          bool       `json:"saved"`
	Location       *string    `json:"location,omitempty"`
	SalaryFrom     *float64   `json:"salaryFrom,omitempty"`
	SalaryTo       *float64   `json:"salaryTo,omitempty"`
	Currency       *string    `json:"currency,omitempty"`
	Experience     *string    `json:"experience,omitempty"`
	EmploymentForm *string    `json:"employmentForm,omitempty"`
	Remote         *bool      `json:"remote,omitempty"`
	URL            string     `json:"url"`
	PublishedAt    *time.Time `json:"publishedAt,omitempty"`
	Kind           string     `json:"kind"`
	Description    *string    `json:"description,omitempty"`
	Requirements   *string    `json:"requirements,omitempty"`
}

func applyPreferenceConstraints(location string, remote bool, salaryMin *float64, profile jobProfile) (string, bool, *float64) {
	if profile.RemoteOnly {
		remote = true
	}
	if salaryMin == nil && profile.SalaryMin > 0 {
		value := float64(profile.SalaryMin)
		salaryMin = &value
	}
	return location, remote, salaryMin
}

func (s *server) listVacancies(w http.ResponseWriter, r *http.Request) {
	user, authErr := s.sessionUser(r)
	if authErr != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Sign-in required"})
		return
	}
	limit := 100
	if raw := r.URL.Query().Get("limit"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > 100 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "limit must be between 1 and 100"})
			return
		}
		limit = parsed
	}
	offset := 0
	if raw := r.URL.Query().Get("offset"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 0 || parsed > 20000 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "offset must be between 0 and 20000"})
			return
		}
		offset = parsed
	}

	queryText := strings.TrimSpace(r.URL.Query().Get("q"))
	kind := r.URL.Query().Get("kind")
	if kind != "" && kind != "job" && kind != "internship" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "kind must be job or internship"})
		return
	}
	location := strings.TrimSpace(r.URL.Query().Get("location"))
	remote := r.URL.Query().Get("remote") == "true"
	experience := strings.TrimSpace(r.URL.Query().Get("experience"))
	employmentForm := strings.TrimSpace(r.URL.Query().Get("employment"))
	usePreferences := r.URL.Query().Get("preferences") == "true"
	savedOnly := r.URL.Query().Get("saved") == "true"
	var preferenceTerms []string
	var preferenceProfile jobProfile
	if usePreferences {
		user, authErr := s.sessionUser(r)
		if authErr != nil {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Sign-in required"})
			return
		}
		var raw []byte
		var enabled bool
		if err := s.db.QueryRowContext(r.Context(), `SELECT profile,enabled FROM user_job_preferences WHERE user_id=$1`, user.ID).Scan(&raw, &enabled); err != nil && !errors.Is(err, sql.ErrNoRows) {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not load preferences"})
			return
		}
		if !enabled {
			usePreferences = false
		}
		if len(raw) > 0 && json.Unmarshal(raw, &preferenceProfile) == nil {
			preferenceTerms = preferenceProfile.SearchTerms
		}
	}
	var salaryMin, salaryMax *float64
	for key, target := range map[string]**float64{"salary_min": &salaryMin, "salary_max": &salaryMax} {
		if raw := strings.TrimSpace(r.URL.Query().Get(key)); raw != "" {
			parsed, err := strconv.ParseFloat(raw, 64)
			if err != nil || parsed < 0 {
				writeJSON(w, http.StatusBadRequest, map[string]string{"error": key + " must be a non-negative number"})
				return
			}
			*target = &parsed
		}
	}
	if salaryMin != nil && salaryMax != nil && *salaryMin > *salaryMax {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "salary_min cannot exceed salary_max"})
		return
	}
	if usePreferences {
		location, remote, salaryMin = applyPreferenceConstraints(location, remote, salaryMin, preferenceProfile)
	}

	order := "v.published_at DESC NULLS LAST, v.id DESC"
	switch r.URL.Query().Get("sort") {
	case "salary_asc":
		order = "COALESCE(v.salary_from,v.salary_to) ASC NULLS LAST, v.id DESC"
	case "salary_desc":
		order = "COALESCE(v.salary_to,v.salary_from) DESC NULLS LAST, v.id DESC"
	}

	where := `v.status = 'active'
		AND ($1 = '' OR (v.title || ' ' || c.name || ' ' || COALESCE(v.location,'') || ' ' || COALESCE(v.description,'') || ' ' || COALESCE(v.requirements,'')) ILIKE '%' || $1 || '%')
		AND ($2 = '' OR v.kind = $2)
		AND ($3 = '' OR COALESCE(v.location,'') ILIKE '%' || $3 || '%')
		AND (NOT $4 OR v.remote = true)
		AND ($5 = '' OR COALESCE(v.experience,'') = $5)
		AND ($6 = '' OR COALESCE(v.employment_form,'') = $6)
		AND ($7::numeric IS NULL OR (v.currency = 'RUR' AND COALESCE(v.salary_to,v.salary_from) >= $7))
		AND ($8::numeric IS NULL OR (v.currency = 'RUR' AND COALESCE(v.salary_from,v.salary_to) <= $8))
		AND (NOT $9::boolean OR (cardinality($10::text[]) > 0 AND EXISTS (
		  SELECT 1 FROM unnest($10::text[]) term
		  WHERE (v.title || ' ' || c.name || ' ' || COALESCE(v.description,'') || ' ' || COALESCE(v.requirements,'')) ILIKE '%' || term || '%'
		)))
		AND (NOT $12::boolean OR EXISTS (SELECT 1 FROM user_saved_vacancies saved WHERE saved.user_id=$11 AND saved.vacancy_id=v.id))`
	countArgs := []any{queryText, kind, location, remote, experience, employmentForm, salaryMin, salaryMax, usePreferences, preferenceTerms, user.ID, savedOnly}
	var total int64
	if err := s.db.QueryRowContext(r.Context(), `SELECT count(*) FROM vacancies v JOIN companies c ON c.id=v.company_id WHERE `+where, countArgs...).Scan(&total); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not count vacancies"})
		return
	}
	query := `
		SELECT v.id, v.title, c.name, COALESCE(c.logo_url,''), EXISTS(SELECT 1 FROM user_saved_vacancies saved WHERE saved.user_id=$11 AND saved.vacancy_id=v.id), v.location, v.salary_from, v.salary_to,
		       v.currency, v.remote, v.experience, v.employment_form, v.url, v.published_at, v.kind, v.description, v.requirements
		FROM vacancies v
		JOIN companies c ON c.id = v.company_id
		WHERE ` + where + ` ORDER BY ` + order + ` LIMIT $13 OFFSET $14`
	args := append(append([]any{}, countArgs...), limit, offset)
	rows, err := s.db.QueryContext(r.Context(), query, args...)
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
			&item.CompanyLogoURL,
			&item.Saved,
			&item.Location,
			&item.SalaryFrom,
			&item.SalaryTo,
			&item.Currency,
			&item.Remote,
			&item.Experience,
			&item.EmploymentForm,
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
	w.Header().Set("X-Total-Count", strconv.FormatInt(total, 10))
	writeJSON(w, http.StatusOK, items)
}

func (s *server) saveVacancyFavorite(w http.ResponseWriter, r *http.Request) {
	s.setVacancyFavorite(w, r, true)
}

func (s *server) removeVacancyFavorite(w http.ResponseWriter, r *http.Request) {
	s.setVacancyFavorite(w, r, false)
}

func (s *server) setVacancyFavorite(w http.ResponseWriter, r *http.Request, saved bool) {
	user, err := s.sessionUser(r)
	if err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Sign-in required"})
		return
	}
	vacancyID, err := strconv.ParseInt(r.PathValue("vacancyID"), 10, 64)
	if err != nil || vacancyID < 1 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid vacancy id"})
		return
	}
	if saved {
		var exists bool
		if err = s.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM vacancies WHERE id=$1 AND status='active')`, vacancyID).Scan(&exists); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not save vacancy"})
			return
		}
		if !exists {
			http.NotFound(w, r)
			return
		}
		_, err = s.db.ExecContext(r.Context(), `INSERT INTO user_saved_vacancies(user_id,vacancy_id) VALUES($1,$2) ON CONFLICT DO NOTHING`, user.ID, vacancyID)
	} else {
		_, err = s.db.ExecContext(r.Context(), `DELETE FROM user_saved_vacancies WHERE user_id=$1 AND vacancy_id=$2`, user.ID, vacancyID)
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not update saved vacancy"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"vacancyId": vacancyID, "saved": saved})
}
