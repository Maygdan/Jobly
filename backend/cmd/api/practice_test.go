package main

import "testing"

func TestNormalizePracticeScore(t *testing.T) {
	tests := []struct {
		name string
		input float64
		want float64
	}{
		{name: "score stays on ten point scale", input: 6.7, want: 6.7},
		{name: "percentage converts to ten point scale", input: 67, want: 6.7},
		{name: "maximum percentage converts to ten", input: 100, want: 10},
		{name: "out of range is preserved for validation", input: 101, want: 101},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := normalizePracticeScore(tt.input); got != tt.want {
				t.Fatalf("normalizePracticeScore(%v) = %v, want %v", tt.input, got, tt.want)
			}
		})
	}
}
