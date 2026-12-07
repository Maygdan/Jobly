package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"net/http"
	"time"
)

type server struct {
	db *sql.DB
}

func (s *server) routes() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/health", s.health)
	mux.Handle("GET /api/v1/vacancies", s.requireAuth(s.listVacancies))
	mux.Handle("GET /api/v1/resumes", s.requireAuth(s.listResumes))
	mux.Handle("POST /api/v1/resumes", s.requireAuth(s.uploadResume))
	mux.Handle("GET /api/v1/resumes/{resumeID}/download", s.requireAuth(s.downloadResume))
	mux.Handle("GET /api/v1/simulation/questions", s.requireAuth(s.listSimulationQuestions))
	mux.Handle("GET /api/v1/simulation/attempts", s.requireAuth(s.listSimulationAttempts))
	mux.Handle("GET /api/v1/knowledge/articles", s.requireAuth(s.listSimulationArticles))
	mux.Handle("POST /api/v1/simulation/attempts", s.requireAuth(s.startSimulationAttempt))
	mux.Handle("GET /api/v1/simulation/attempts/{attemptID}", s.requireAuth(s.getSimulationAttempt))
	mux.Handle("POST /api/v1/simulation/attempts/{attemptID}/answer", s.requireAuth(s.answerSimulationQuestion))
	mux.Handle("POST /api/v1/simulation/attempts/{attemptID}/pause", s.requireAuth(s.pauseSimulationAttempt))
	mux.Handle("POST /api/v1/simulation/attempts/{attemptID}/resume", s.requireAuth(s.resumeSimulationAttempt))
	mux.Handle("POST /api/v1/simulation/attempts/{attemptID}/interrupt", s.requireAuth(s.interruptSimulationAttempt))
	mux.HandleFunc("POST /api/v1/auth/register", s.register)
	mux.HandleFunc("POST /api/v1/auth/login", s.login)
	mux.HandleFunc("POST /api/v1/auth/logout", s.logout)
	mux.HandleFunc("GET /api/v1/auth/me", s.me)
	return mux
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

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
