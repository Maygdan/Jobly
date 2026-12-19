package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Codewars' documented API can fetch a known challenge by slug, but it does
// not expose a public challenge-search/list endpoint. Keep this curated list
// small and return attribution metadata plus an outbound link; challenge
// statements and tests remain hosted and evaluated by Codewars.
var codewarsSlugs = []string{
	"opposite-number",
	"return-negative",
	"sum-of-two-lowest-positive-integers",
	"valid-braces",
	"duplicate-encoder",
	"find-the-odd-int",
	"array-diff",
	"human-readable-duration-format",
	// Codewars v1 has no public kata search/list endpoint, so keep a broader
	// verified catalogue of popular challenges and fetch their live metadata.
	"square-n-sum",
	"sum-arrays",
	"get-the-middle-character",
	"shortest-word",
	"descending-order",
	"mumbling",
	"disemvowel-trolls",
	"find-the-unique-number",
	"counting-duplicates",
	"who-likes-it",
	"create-phone-number",
	"persistent-bugger",
	"greed-is-good",
	"detect-pangram",
	"moving-zeros-to-the-end",
	"tribonacci-sequence",
	"valid-parentheses",
	"human-readable-time",
	"find-the-parity-outlier",
	"split-strings",
	"isograms",
	"roman-numerals-encoder",
	"rgb-to-hex-conversion",
	"make-a-function-that-does-arithmetic",
	"find-the-next-perfect-square",
	"friend-or-foe",
	"convert-string-to-camel-case",
	"your-order-please",
	"unique-in-order",
	"count-the-smiley-faces",
	"mexican-wave",
	"validate-credit-card-number",
}

type codewarsChallenge struct {
	Slug      string   `json:"slug"`
	Name      string   `json:"name"`
	Description string `json:"description"`
	URL       string   `json:"url"`
	Category  string   `json:"category"`
	Tags      []string `json:"tags"`
	Languages []string `json:"languages"`
	Rank      struct {
		Name string `json:"name"`
	} `json:"rank"`
}

func (s *server) listCodewarsChallenges(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()
	client := &http.Client{Timeout: 7 * time.Second}
	results := make([]codewarsChallenge, len(codewarsSlugs))
	valid := make([]bool, len(codewarsSlugs))
	var wg sync.WaitGroup
	for i, slug := range codewarsSlugs {
		wg.Add(1)
		go func(i int, slug string) {
			defer wg.Done()
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://www.codewars.com/api/v1/code-challenges/"+slug, nil)
			if err != nil {
				return
			}
			req.Header.Set("Accept", "application/json")
			req.Header.Set("User-Agent", "Jobly-StudentProject/1.0 (Codewars public API integration)")
			resp, err := client.Do(req)
			if err != nil {
				return
			}
			defer resp.Body.Close()
			if resp.StatusCode != http.StatusOK {
				return
			}
			var item codewarsChallenge
			if json.NewDecoder(io.LimitReader(resp.Body, 256<<10)).Decode(&item) != nil || item.Name == "" {
				return
			}
			item.Slug = slug
			item.URL = "https://www.codewars.com/kata/" + slug
			if item.Tags == nil {
				item.Tags = []string{}
			}
			if item.Languages == nil {
				item.Languages = []string{}
			}
			results[i], valid[i] = item, true
		}(i, slug)
	}
	wg.Wait()
	out := make([]codewarsChallenge, 0, len(results))
	for i, item := range results {
		if valid[i] {
			out = append(out, item)
		}
	}
	if len(out) == 0 {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": "Codewars сейчас недоступен. Попробуйте позже."})
		return
	}
	// Avoid returning unexpected URLs from upstream data; links always point to
	// the canonical Codewars kata page for the allowlisted slug.
	for i := range out {
		out[i].URL = "https://www.codewars.com/kata/" + strings.TrimSpace(out[i].Slug)
	}
	writeJSON(w, http.StatusOK, out)
}
