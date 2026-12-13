package main

import "testing"

func TestHHEmployerLogoSelectsSupportedSizeAndTrustedHost(t *testing.T) {
	logo := hhEmployerLogo(map[string]string{
		"90":       "https://hh.ru/logo-small.png",
		"240":      "https://hhcdn.ru/logo-medium.png",
		"original": "https://hh.ru/logo.png",
	})
	if logo != "https://hh.ru/logo-small.png" {
		t.Fatalf("expected the 90px logo, got %q", logo)
	}
}

func TestHHEmployerLogoRejectsUntrustedOrInsecureURLs(t *testing.T) {
	for _, candidate := range []string{
		"http://hh.ru/logo.png",
		"https://example.com/logo.png",
		"https://hh.ru.example.com/logo.png",
	} {
		if got := hhEmployerLogo(map[string]string{"90": candidate}); got != "" {
			t.Errorf("expected %q to be rejected, got %q", candidate, got)
		}
	}
}
