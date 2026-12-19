package main

import (
	"encoding/json"
	"net/http"
	"regexp"
	"strings"
	"time"
)

var codewarsSlugPattern = regexp.MustCompile(`^[a-z0-9-]{1,160}$`)

type codewarsHistoryItem struct {
	ID        int64  `json:"id"`
	Slug      string `json:"slug"`
	TaskName  string `json:"taskName"`
	Language  string `json:"language"`
	Result    string `json:"result"`
	CreatedAt string `json:"createdAt"`
}

func (s *server) listCodewarsHistory(w http.ResponseWriter, r *http.Request) {
	user, err := s.sessionUser(r)
	if err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Sign-in required"})
		return
	}
	rows, err := s.db.QueryContext(r.Context(), `SELECT id,kata_slug,task_name,language,result,created_at FROM codewars_attempt_history WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50`, user.ID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not load Codewars history."})
		return
	}
	defer rows.Close()
	items := make([]codewarsHistoryItem, 0)
	for rows.Next() {
		var item codewarsHistoryItem
		var createdAt time.Time
		if err := rows.Scan(&item.ID, &item.Slug, &item.TaskName, &item.Language, &item.Result, &createdAt); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not read Codewars history."})
			return
		}
		item.CreatedAt = createdAt.UTC().Format(time.RFC3339)
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not read Codewars history."})
		return
	}
	writeJSON(w, http.StatusOK, items)
}

func (s *server) saveCodewarsHistory(w http.ResponseWriter, r *http.Request) {
	user, err := s.sessionUser(r)
	if err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Sign-in required"})
		return
	}
	var in struct {
		Slug     string `json:"slug"`
		TaskName string `json:"taskName"`
		Language string `json:"language"`
		Result   string `json:"result"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	if json.NewDecoder(r.Body).Decode(&in) != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid history entry."})
		return
	}
	in.Slug = strings.TrimSpace(in.Slug)
	in.TaskName = strings.TrimSpace(in.TaskName)
	in.Language = strings.TrimSpace(in.Language)
	validLanguage := false
	for language := range codewarsRunnerLanguages {
		if language == in.Language {
			validLanguage = true
			break
		}
	}
	validResult := in.Result == "sample_passed" || in.Result == "sample_failed" || in.Result == "executed" || in.Result == "error"
	if !codewarsSlugPattern.MatchString(in.Slug) || len(in.TaskName) < 1 || len(in.TaskName) > 240 || !validLanguage || !validResult {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid history entry."})
		return
	}
	_, err = s.db.ExecContext(r.Context(), `INSERT INTO codewars_attempt_history(user_id,kata_slug,task_name,language,result) VALUES($1,$2,$3,$4,$5)`, user.ID, in.Slug, in.TaskName, in.Language, in.Result)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not save Codewars history."})
		return
	}
	writeJSON(w, http.StatusCreated, map[string]bool{"saved": true})
}
