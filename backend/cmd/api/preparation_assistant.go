package main

import (
	"encoding/json"
	"net/http"
	"strings"
)

func (s *server) preparationAssistant(w http.ResponseWriter, r *http.Request) {
	user, err := s.sessionUser(r)
	if err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Sign-in required"})
		return
	}
	var in struct {
		Scenario string        `json:"scenario"`
		Messages []chatMessage `json:"messages"`
		Input    string        `json:"input"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 32<<10)
	if json.NewDecoder(r.Body).Decode(&in) != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid preparation request"})
		return
	}
	system := preparationPrompt(in.Scenario)
	if system == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Choose a supported preparation scenario"})
		return
	}
	in.Input = strings.TrimSpace(in.Input)
	if in.Input == "" || len([]rune(in.Input)) > 2000 || len(in.Messages) > 10 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Enter a prompt of up to 2000 characters"})
		return
	}
	for i := range in.Messages {
		if (in.Messages[i].Role != "user" && in.Messages[i].Role != "assistant") || len([]rune(in.Messages[i].Content)) > 2000 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid conversation history"})
			return
		}
	}
	state, err := s.readPreferences(r.Context(), user.ID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not load career profile"})
		return
	}
	contextJSON, _ := json.Marshal(map[string]any{"profile": state.Profile, "conversation": in.Messages, "request": in.Input})
	var result struct {
		Answer    string `json:"answer"`
		FollowUp  string `json:"followUp"`
	}
	if err := callLocalLLM(r.Context(), system, string(contextJSON), &result); err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "Local model is unavailable. Start the llm service and retry."})
		return
	}
	if strings.TrimSpace(result.Answer) == "" {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "The local model returned an empty answer. Please try again."})
		return
	}
	writeJSON(w, http.StatusOK, result)
}
