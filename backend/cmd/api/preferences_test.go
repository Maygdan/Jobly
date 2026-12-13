package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"reflect"
	"testing"
)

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
