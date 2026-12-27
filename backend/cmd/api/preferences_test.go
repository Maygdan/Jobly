package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"strings"
	"testing"
)

func TestSearchTermIncludesMatchingSkill(t *testing.T) {
	profile := normalizeJobProfile(jobProfile{
		Skills: []string{"работа с React", "Java"},
		SearchTerms: []string{"React разработчик", "JavaScript"},
	})
	if !reflect.DeepEqual(profile.SearchTerms, []string{"React разработчик", "JavaScript", "React"}) {
		t.Fatalf("unexpected terms %v", profile.SearchTerms)
	}
}

func TestIncompleteAssistantResponse(t *testing.T) {
	const incomplete = "Резюме обновлено и дополнено:"
	for _, message := range []string{normalizePreferenceAssistantMessage(incomplete), normalizeResumeAssistantMessage(incomplete, "")} {
		if message == incomplete || message == "" {
			t.Fatal("expected a follow-up instead of an unfinished heading")
		}
	}
}

func TestLocalLLMJSONSchema(t *testing.T) {
	type result struct {
		Score          float64 `json:"score"`
		ShortFeedback  string  `json:"shortFeedback"`
		DetailedAnswer string  `json:"detailedAnswer"`
	}
	schema := localLLMJSONSchema(reflect.TypeOf(result{}))
	if schema["type"] != "object" || schema["additionalProperties"] != false {
		t.Fatalf("unexpected object schema: %#v", schema)
	}
	props := schema["properties"].(map[string]any)
	score := props["score"].(map[string]any)
	if score["minimum"] != 0 || score["maximum"] != 10 {
		t.Fatalf("score bounds missing: %#v", score)
	}
	if props["shortFeedback"].(map[string]any)["minLength"] != 1 {
		t.Fatalf("required text field should be non-empty: %#v", props["shortFeedback"])
	}
}

func TestNormalizeResumeAssistantMessage(t *testing.T) {
	resumeText := "Алексей Петров\nPython-разработчик с опытом\nНавыки: Python, SQL"
	tests := []struct {
		name    string
		message string
		want    string
	}{
		{name: "name only", message: "Алексей Петров", want: "Профиль резюме подготовлен. Какие задачи или направления вам интереснее всего?"},
		{name: "generic draft", message: "Черновой профиль кандидата", want: "Профиль резюме подготовлен. Какие задачи или направления вам интереснее всего?"},
		{name: "verbose profile", message: "Алексей Петров **Роль:** Python-разработчик **Опыт работы:** 2 года", want: "Профиль резюме подготовлен. Какие задачи или направления вам интереснее всего?"},
		{name: "empty", message: "", want: "Профиль резюме подготовлен. Какие задачи или направления вам интереснее всего?"},
		{name: "short fragment", message: "Python", want: "Профиль резюме подготовлен. Какие задачи или направления вам интереснее всего?"},
		{name: "question", message: "Какие задачи вам интереснее всего?", want: "Какие задачи вам интереснее всего?"},
		{name: "summary", message: "Профиль содержит Python и SQL для backend-разработки.", want: "Профиль содержит Python и SQL для backend-разработки."},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := normalizeResumeAssistantMessage(tt.message, resumeText); got != tt.want {
				t.Fatalf("normalizeResumeAssistantMessage(%q) = %q, want %q", tt.message, got, tt.want)
			}
		})
	}
}

func TestJobProfileHasMeaningfulData(t *testing.T) {
	if jobProfileHasMeaningfulData(jobProfile{}) {
		t.Fatal("empty profile should be rejected")
	}
	if !jobProfileHasMeaningfulData(jobProfile{Skills: []string{"Go"}}) {
		t.Fatal("profile with extracted skills should be accepted")
	}
}

func TestMergeJobProfilesKeepsExistingAndAddsIncomingData(t *testing.T) {
	existing := jobProfile{
		Summary: "Начало обучения в 9 классе.",
		Roles: []string{"Frontend developer"},
		Skills: []string{"JavaScript"},
		SearchTerms: []string{"JavaScript"},
	}
	incoming := jobProfile{
		Summary: "Краткий профиль frontend-разработчика.",
		Roles: []string{"React developer"},
		Skills: []string{"React","TypeScript"},
		SearchTerms: []string{"React","TypeScript"},
	}
	merged := mergeJobProfiles(existing,incoming)
	if !reflect.DeepEqual(merged.Roles, []string{"Frontend developer","React developer"}) {
		t.Fatalf("roles were not merged: %#v", merged.Roles)
	}
	if !reflect.DeepEqual(merged.Skills, []string{"JavaScript","React","TypeScript"}) {
		t.Fatalf("skills were not merged: %#v", merged.Skills)
	}
	if merged.Summary != "Краткий профиль frontend-разработчика." {
		t.Fatalf("incoming concise summary should be used: %q", merged.Summary)
	}
}

func TestCallLocalLLMUsesStrictSchemaAndDecodesResponse(t *testing.T) {
	var gotRequest map[string]any
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/chat/completions" {
			t.Errorf("unexpected path: %s", r.URL.Path)
		}
		if err := json.NewDecoder(r.Body).Decode(&gotRequest); err != nil {
			t.Errorf("decode request: %v", err)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"question\":\"What is a component?\",\"referenceAnswer\":\"A reusable UI unit.\"}"}}]}`))
	}))
	defer model.Close()
	t.Setenv("LLM_BASE_URL", model.URL+"/v1")
	t.Setenv("LLM_MODEL", "test-model")
	// An invalid timeout value must fall back to the default instead of failing.
	oldTimeout, hadTimeout := os.LookupEnv("LLM_TIMEOUT_SECONDS")
	t.Setenv("LLM_TIMEOUT_SECONDS", "not-a-number")
	defer func() {
		if hadTimeout {
			_ = os.Setenv("LLM_TIMEOUT_SECONDS", oldTimeout)
		} else {
			_ = os.Unsetenv("LLM_TIMEOUT_SECONDS")
		}
	}()

	var result struct {
		Question        string `json:"question"`
		ReferenceAnswer string `json:"referenceAnswer"`
	}
	if err := callLocalLLM(context.Background(), "system", "prompt", &result); err != nil {
		t.Fatalf("callLocalLLM returned error: %v", err)
	}
	if result.Question != "What is a component?" || result.ReferenceAnswer != "A reusable UI unit." {
		t.Fatalf("unexpected decoded result: %#v", result)
	}
	if gotRequest["max_tokens"] != float64(384) {
		t.Fatalf("question generation token cap = %v, want 384", gotRequest["max_tokens"])
	}
	format := gotRequest["response_format"].(map[string]any)
	if format["type"] != "json_schema" {
		t.Fatalf("response format is not strict JSON schema: %#v", format)
	}
}

func TestCallLocalLLMRetriesRepeatLimitOnce(t *testing.T) {
	calls := 0
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request map[string]any
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Errorf("decode request: %v", err)
		}
		calls++
		if calls == 1 {
			if request["frequency_penalty"] != float64(0.2) {
				t.Errorf("initial frequency penalty = %v", request["frequency_penalty"])
			}
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"error":{"message":"prediction aborted, token repeat limit reached"}}`))
			return
		}
		if request["frequency_penalty"] != float64(0.8) || request["presence_penalty"] != float64(0.4) {
			t.Errorf("retry penalties = %v/%v", request["frequency_penalty"], request["presence_penalty"])
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"question\":\"A question\",\"referenceAnswer\":\"A short answer\"}"}}]}`))
	}))
	defer model.Close()
	t.Setenv("LLM_BASE_URL", model.URL+"/v1")
	t.Setenv("LLM_MODEL", "test-model")
	var result struct {
		Question        string `json:"question"`
		ReferenceAnswer string `json:"referenceAnswer"`
	}
	if err := callLocalLLM(context.Background(), "system", "prompt", &result); err != nil {
		t.Fatalf("repeat-limit retry failed: %v", err)
	}
	if calls != 2 || result.Question != "A question" {
		t.Fatalf("calls=%d result=%#v; want one retry and decoded output", calls, result)
	}
}

func TestCallLocalLLMProfileGetsLargeLimitAndRetriesInvalidJSON(t *testing.T) {
	calls := 0
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var request map[string]any
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Errorf("decode request: %v", err)
		}
		calls++
		if request["max_tokens"] != float64(2048) {
			t.Errorf("profile max_tokens = %v, want 2048", request["max_tokens"])
		}
		w.Header().Set("Content-Type", "application/json")
		if calls == 1 {
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"profile\":{\"summary\":\"partial"}}]}`))
			return
		}
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"profile\":{\"summary\":\"Backend Python profile\",\"skills\":[\"Python\"],\"roles\":[\"Python developer\"],\"interests\":[],\"searchTerms\":[\"Python\"],\"locations\":[],\"remoteOnly\":false,\"salaryMin\":0},\"assistantMessage\":\"Какие задачи вам интереснее?\",\"ready\":false}"}}]}`))
	}))
	defer model.Close()
	t.Setenv("LLM_BASE_URL", model.URL+"/v1")
	t.Setenv("LLM_MODEL", "test-model")

	var result struct {
		Profile jobProfile `json:"profile"`
		AssistantMessage string `json:"assistantMessage"`
		Ready bool `json:"ready"`
	}
	if err := callLocalLLM(context.Background(), "system", "resume", &result); err != nil {
		t.Fatalf("invalid JSON retry failed: %v", err)
	}
	if calls != 2 || result.Profile.Summary != "Backend Python profile" {
		t.Fatalf("calls=%d result=%#v; want one invalid-JSON retry", calls, result)
	}
}

func TestLLMPromptsCoverSupportedScenarios(t *testing.T) {
	if resumeAnalysisPrompt() == "" {
		t.Fatal("resume analysis prompt must not be empty")
	}
	if preferenceChatPrompt() == "" {
		t.Fatal("preference chat prompt must not be empty")
	}
	if preparationPrompt("unknown") != "" {
		t.Fatal("unknown preparation scenario must be rejected")
	}
	for _, scenario := range []string{"interview", "self_presentation", "technical_topic"} {
		if preparationPrompt(scenario) == "" {
			t.Fatalf("preparation prompt is empty for %q", scenario)
		}
	}
	for _, scenario := range []string{"technical", "interview", "general"} {
		if practiceQuestionPrompt(scenario) == "" {
			t.Fatalf("practice question prompt is empty for %q", scenario)
		}
	}
	if practiceQuestionPrompt("unknown") != "" {
		t.Fatal("unknown practice scenario must be rejected")
	}
	for _, action := range []string{"translate", "ask"} {
		prompt := codewarsPrompt(action)
		if prompt == "" || !strings.Contains(prompt, "Сценарий Codewars") {
			t.Fatalf("Codewars prompt is incomplete for action %q", action)
		}
	}
}
