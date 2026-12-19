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
	mux.Handle("PUT /api/v1/vacancies/{vacancyID}/favorite", s.requireAuth(s.saveVacancyFavorite))
	mux.Handle("DELETE /api/v1/vacancies/{vacancyID}/favorite", s.requireAuth(s.removeVacancyFavorite))
	mux.Handle("GET /api/v1/resumes", s.requireAuth(s.listResumes))
	mux.Handle("POST /api/v1/resumes", s.requireAuth(s.uploadResume))
	mux.Handle("POST /api/v1/resumes/{resumeID}/analyze", s.requireAuth(s.analyzeResume))
	mux.Handle("GET /api/v1/resumes/{resumeID}/download", s.requireAuth(s.downloadResume))
	mux.Handle("GET /api/v1/preferences", s.requireAuth(s.getPreferences))
	mux.Handle("PATCH /api/v1/preferences", s.requireAuth(s.updatePreferences))
	mux.Handle("POST /api/v1/preferences/chat", s.requireAuth(s.chatPreferences))
	mux.Handle("POST /api/v1/assistant/preparation", s.requireAuth(s.preparationAssistant))
	mux.Handle("GET /api/v1/preparation/codewars", s.requireAuth(s.listCodewarsChallenges))
	mux.Handle("POST /api/v1/preparation/codewars/help", s.requireAuth(s.codewarsHelp))
	mux.Handle("POST /api/v1/preparation/codewars/execute", s.requireAuth(s.executeCodewarsSubmission))
	mux.Handle("GET /api/v1/preparation/codewars/history", s.requireAuth(s.listCodewarsHistory))
	mux.Handle("POST /api/v1/preparation/codewars/history", s.requireAuth(s.saveCodewarsHistory))
	mux.Handle("POST /api/v1/assistant/practice/sessions", s.requireAuth(s.startPracticeSession))
	mux.Handle("GET /api/v1/assistant/practice/sessions", s.requireAuth(s.listPracticeSessions))
	mux.Handle("GET /api/v1/assistant/practice/sessions/{sessionID}", s.requireAuth(s.getPracticeSession))
	mux.Handle("POST /api/v1/assistant/practice/sessions/{sessionID}/answer", s.requireAuth(s.answerPracticeQuestion))
	mux.Handle("POST /api/v1/assistant/practice/sessions/{sessionID}/next", s.requireAuth(s.nextPracticeQuestion))
	mux.Handle("POST /api/v1/assistant/practice/sessions/{sessionID}/complete", s.requireAuth(s.completePracticeSession))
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
	mux.HandleFunc("GET /api/v1/auth/providers", s.authProviders)
	mux.HandleFunc("GET /api/v1/auth/oauth/{provider}/start", s.oauthStart)
	mux.HandleFunc("GET /api/v1/auth/oauth/{provider}/callback", s.oauthCallback)
	mux.HandleFunc("POST /api/v1/auth/email/confirm", s.confirmEmail)
	mux.HandleFunc("POST /api/v1/auth/password/reset/request", s.requestPasswordReset)
	mux.HandleFunc("POST /api/v1/auth/password/reset", s.resetPassword)
	mux.HandleFunc("POST /api/v1/auth/email/verification/resend", s.resendVerification)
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
