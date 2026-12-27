package main

import "testing"

func TestApplyPreferenceConstraintsDoesNotInferDesiredLocationFromResume(t *testing.T) {
	profile := jobProfile{
		Locations:  []string{"Candidate city"},
		RemoteOnly: true,
		SalaryMin:  80000,
	}

	location, remote, salaryMin := applyPreferenceConstraints("", false, nil, profile)
	if location != "" {
		t.Fatalf("resume location should not become a search constraint, got %q", location)
	}
	if !remote {
		t.Fatal("explicit remote-only preference was not applied")
	}
	if salaryMin == nil || *salaryMin != 80000 {
		t.Fatalf("salary preference = %v, want 80000", salaryMin)
	}

	location, _, _ = applyPreferenceConstraints("User-selected city", false, nil, profile)
	if location != "User-selected city" {
		t.Fatalf("explicit search location was changed to %q", location)
	}
}
