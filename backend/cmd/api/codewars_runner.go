package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"
)

// Only published Judge0 CE runtimes are accepted. Execution is sandboxed by
// Judge0; callers cannot choose compiler flags or resource limits.
var codewarsRunnerLanguages = map[string]int{
	"python": 100, "javascript": 102, "typescript": 101,
	"go": 107, "java": 91, "c": 103, "cpp": 105,
	"ruby": 72, "php": 98,
}

type codeExecutionResult struct {
	Stdout        *string `json:"stdout"`
	Stderr        *string `json:"stderr"`
	CompileOutput *string `json:"compile_output"`
	Time          *string `json:"time"`
	Memory        *int    `json:"memory"`
	Status        struct {
		ID          int    `json:"id"`
		Description string `json:"description"`
	} `json:"status"`
}

func (s *server) executeCodewarsSubmission(w http.ResponseWriter, r *http.Request) {
	if _, err := s.sessionUser(r); err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Sign-in required"})
		return
	}
	var in struct {
		Language string `json:"language"`
		Source   string `json:"source"`
		Stdin    string `json:"stdin"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 80<<10)
	if json.NewDecoder(r.Body).Decode(&in) != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Invalid request or source too large (maximum 64 KB)."})
		return
	}
	languageID, ok := codewarsRunnerLanguages[in.Language]
	if !ok || strings.TrimSpace(in.Source) == "" || len(in.Source) > 64<<10 || len(in.Stdin) > 12<<10 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Choose a supported language, provide code (up to 64 KB) and input (up to 12 KB)."})
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 25*time.Second)
	defer cancel()
	payload, _ := json.Marshal(map[string]any{
		"language_id": languageID,
		"source_code": in.Source,
		"stdin": in.Stdin,
		"cpu_time_limit": 2,
		"cpu_extra_time": 0.5,
		"wall_time_limit": 5,
		"memory_limit": 128000,
		"stack_limit": 64000,
		"max_processes_and_or_threads": 20,
		"enable_network": false,
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://ce.judge0.com/submissions?wait=true&base64_encoded=false", bytes.NewReader(payload))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not prepare code execution."})
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	client := &http.Client{Timeout: 24 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "Сервис запуска Judge0 недоступен. Повторите попытку позже."})
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "Judge0 отклонил запрос. Код остался в редакторе. Повторите запуск позже."})
		return
	}
	var result codeExecutionResult
	if json.NewDecoder(io.LimitReader(resp.Body, 24<<10)).Decode(&result) != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "Не удалось прочитать результат запуска."})
		return
	}
	writeJSON(w, http.StatusOK, result)
}
