package main

import (
	"encoding/json"
	"net/http"
	"strings"
)

type codewarsHelpMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

func (s *server) codewarsHelp(w http.ResponseWriter, r *http.Request) {
	if _, err := s.sessionUser(r); err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Войдите в аккаунт, чтобы воспользоваться помощником."})
		return
	}
	var in struct {
		Action      string                `json:"action"`
		Name        string                `json:"name"`
		Description string                `json:"description"`
		Translation string                `json:"translation"`
		Question    string                `json:"question"`
		Messages    []codewarsHelpMessage `json:"messages"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	if json.NewDecoder(r.Body).Decode(&in) != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Не удалось прочитать запрос."})
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	in.Description = strings.TrimSpace(in.Description)
	in.Translation = strings.TrimSpace(in.Translation)
	in.Question = strings.TrimSpace(in.Question)
	if in.Name == "" || len([]rune(in.Name)) > 240 || in.Description == "" || len([]rune(in.Description)) > 16000 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Название задачи или условие отсутствует либо слишком длинное."})
		return
	}
	if len(in.Messages) > 10 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "История диалога слишком длинная. Начните новый вопрос."})
		return
	}
	for _, message := range in.Messages {
		if (message.Role != "user" && message.Role != "assistant") || len([]rune(message.Content)) > 1600 {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Некорректная история диалога."})
			return
		}
	}
	if in.Action == "ask" && (in.Question == "" || len([]rune(in.Question)) > 1600) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Введите вопрос длиной до 1600 символов."})
		return
	}
	if in.Action != "translate" && in.Action != "ask" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Неизвестный режим помощника."})
		return
	}

	// Request only the field that this action needs. A required non-empty
	// answer would otherwise conflict with the translation prompt.
	var output any
	var translation struct { Translation string `json:"translation"` }
	var hint struct { Answer string `json:"answer"` }
	payload := map[string]any{"taskTitle": in.Name, "condition": in.Description}
	if in.Action == "translate" {
		output = &translation
	} else {
		output = &hint
		payload["question"] = in.Question
		payload["conversation"] = in.Messages
	}
	data, _ := json.Marshal(payload)
	prompt := codewarsPrompt(in.Action)
	for attempt := 0; attempt < 2; attempt++ {
		if err := callLocalLLM(r.Context(), prompt, string(data), output); err != nil {
			break
		}
		text := strings.TrimSpace(translation.Translation + hint.Answer)
		if len([]rune(text)) >= 12 && strings.ContainsAny(strings.ToLower(text), "абвгдеёжзийклмнопрстуфхцчшщъыьэюя") {
			writeJSON(w, http.StatusOK, map[string]string{"translation": translation.Translation, "answer": hint.Answer})
			return
		}
		prompt += "\nОбязательно напиши развёрнутый текст на русском языке."
	}
	writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "Помощник не смог подготовить ответ. Попробуйте ещё раз."})
}
