package main

import (
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math/big"
	"mime"
	"net/http"
	"net/mail"
	"net/smtp"
	"net/url"
	"os"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

type identityProfile struct{ Subject, Email, Name string }
type oauthTokenReply struct {
	AccessToken string `json:"access_token"`
	IDToken     string `json:"id_token"`
	DeviceID    string `json:"device_id"`
	Error       string `json:"error"`
}

func enabledProviders() map[string]bool {
	return map[string]bool{
		"yandex":   os.Getenv("YANDEX_CLIENT_ID") != "" && os.Getenv("YANDEX_CLIENT_SECRET") != "" && os.Getenv("YANDEX_REDIRECT_URI") != "",
		"vk":       os.Getenv("VK_CLIENT_ID") != "" && os.Getenv("VK_REDIRECT_URI") != "",
		"telegram": os.Getenv("TELEGRAM_CLIENT_ID") != "" && os.Getenv("TELEGRAM_CLIENT_SECRET") != "" && os.Getenv("TELEGRAM_REDIRECT_URI") != "",
	}
}

func (s *server) authProviders(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, enabledProviders())
}

func randomURLToken(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}
func tokenDigest(value string) string {
	sum := sha256.Sum256([]byte(value))
	return hex.EncodeToString(sum[:])
}
func safeAuthReturn(path string) string {
	if strings.HasPrefix(path, "/") && !strings.HasPrefix(path, "//") && !strings.ContainsAny(path, "\\\r\n") {
		return path
	}
	return "/"
}
func validEmailAddress(value string) bool {
	parsed, err := mail.ParseAddress(value)
	return err == nil && parsed.Address == value && !strings.ContainsAny(value, "\r\n")
}

func (s *server) oauthStart(w http.ResponseWriter, r *http.Request) {
	provider := r.PathValue("provider")
	enabled := enabledProviders()
	if !enabled[provider] {
		http.Error(w, "This sign-in provider is not configured yet.", http.StatusServiceUnavailable)
		return
	}
	state, err := randomURLToken(32)
	if err != nil {
		http.Error(w, "Authentication request failed. Please try again.", 500)
		return
	}
	verifier := ""
	if provider == "vk" || provider == "telegram" {
		verifier, err = randomURLToken(48)
		if err != nil {
			http.Error(w, "Authentication request failed. Please try again.", 500)
			return
		}
	}
	returnTo := safeAuthReturn(r.URL.Query().Get("next"))
	_, _ = s.db.ExecContext(r.Context(), `DELETE FROM oauth_states WHERE expires_at<now()`)
	_, err = s.db.ExecContext(r.Context(), `INSERT INTO oauth_states(state_hash,provider,verifier,return_to,expires_at) VALUES($1,$2,$3,$4,now()+interval '10 minutes')`, tokenDigest(state), provider, verifier, returnTo)
	if err != nil {
		log.Printf("create oauth state: %v", err)
		http.Error(w, "Could not start sign-in.", 500)
		return
	}
	var target string
	switch provider {
	case "yandex":
		q := url.Values{"response_type": {"code"}, "client_id": {os.Getenv("YANDEX_CLIENT_ID")}, "redirect_uri": {os.Getenv("YANDEX_REDIRECT_URI")}, "scope": {"login:info login:email"}, "state": {state}}
		target = "https://oauth.yandex.ru/authorize?" + q.Encode()
	case "vk":
		sum := sha256.Sum256([]byte(verifier))
		challenge := base64.RawURLEncoding.EncodeToString(sum[:])
		q := url.Values{"response_type": {"code"}, "client_id": {os.Getenv("VK_CLIENT_ID")}, "redirect_uri": {os.Getenv("VK_REDIRECT_URI")}, "scope": {"vkid.personal_info email"}, "state": {state}, "code_challenge": {challenge}, "code_challenge_method": {"S256"}}
		target = "https://id.vk.ru/authorize?" + q.Encode()
	case "telegram":
		sum := sha256.Sum256([]byte(verifier))
		challenge := base64.RawURLEncoding.EncodeToString(sum[:])
		q := url.Values{"response_type": {"code"}, "client_id": {os.Getenv("TELEGRAM_CLIENT_ID")}, "redirect_uri": {os.Getenv("TELEGRAM_REDIRECT_URI")}, "scope": {"openid profile"}, "state": {state}, "nonce": {state}, "code_challenge": {challenge}, "code_challenge_method": {"S256"}}
		target = "https://oauth.telegram.org/auth?" + q.Encode()
	}
	http.Redirect(w, r, target, http.StatusFound)
}

func (s *server) oauthCallback(w http.ResponseWriter, r *http.Request) {
	provider := r.PathValue("provider")
	state := r.URL.Query().Get("state")
	code := r.URL.Query().Get("code")
	var verifier, returnTo string
	err := s.db.QueryRowContext(r.Context(), `DELETE FROM oauth_states WHERE state_hash=$1 AND provider=$2 AND expires_at>now() RETURNING verifier,return_to`, tokenDigest(state), provider).Scan(&verifier, &returnTo)
	if err != nil || state == "" {
		s.oauthFailure(w, r, "Sign-in validation failed. Please try again.")
		return
	}
	if r.URL.Query().Get("error") != "" || code == "" {
		s.oauthFailure(w, r, "Sign-in was cancelled or not completed.")
		return
	}
	profile, err := exchangeIdentity(r, provider, code, r.URL.Query().Get("device_id"), verifier, state)
	if err != nil {
		log.Printf("%s oauth callback: %v", provider, err)
		s.oauthFailure(w, r, "Could not verify your account with the provider.")
		return
	}
	userID, err := s.findOrCreateIdentity(r, provider, profile)
	if err != nil {
		log.Printf("save %s identity: %v", provider, err)
		if err.Error() == "email already registered" {
			s.oauthFailure(w, r, "This email is already registered. Sign in with email and password.")
			return
		}
		s.oauthFailure(w, r, "Could not create or find the Jobly account.")
		return
	}
	if err = s.createSession(w, r, userID); err != nil {
		log.Printf("create oauth session: %v", err)
		s.oauthFailure(w, r, "Could not start a Jobly session.")
		return
	}
	if returnTo == "" {
		returnTo = "/"
	}
	http.Redirect(w, r, safeAuthReturn(returnTo), http.StatusSeeOther)
}

func (s *server) oauthFailure(w http.ResponseWriter, r *http.Request, message string) {
	http.Redirect(w, r, "/login?oauth_error="+url.QueryEscape(message), http.StatusSeeOther)
}

func exchangeIdentity(r *http.Request, provider, code, deviceID, verifier, state string) (identityProfile, error) {
	client := &http.Client{Timeout: 12 * time.Second}
	redirectURI := ""
	values := url.Values{"grant_type": {"authorization_code"}, "code": {code}}
	switch provider {
	case "yandex":
		redirectURI = os.Getenv("YANDEX_REDIRECT_URI")
		values.Set("client_id", os.Getenv("YANDEX_CLIENT_ID"))
		values.Set("client_secret", os.Getenv("YANDEX_CLIENT_SECRET"))
		values.Set("redirect_uri", redirectURI)
		request, err := http.NewRequestWithContext(r.Context(), http.MethodPost, "https://oauth.yandex.ru/token", strings.NewReader(values.Encode()))
		if err != nil {
			return identityProfile{}, err
		}
		request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		response, err := client.Do(request)
		if err != nil {
			return identityProfile{}, err
		}
		defer response.Body.Close()
		var token oauthTokenReply
		if err = json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&token); err != nil {
			return identityProfile{}, err
		}
		if response.StatusCode/100 != 2 || token.AccessToken == "" {
			return identityProfile{}, fmt.Errorf("yandex token exchange returned %s", response.Status)
		}
		request, err = http.NewRequestWithContext(r.Context(), http.MethodGet, "https://login.yandex.ru/info?format=json", nil)
		if err != nil {
			return identityProfile{}, err
		}
		request.Header.Set("Authorization", "OAuth "+token.AccessToken)
		response, err = client.Do(request)
		if err != nil {
			return identityProfile{}, err
		}
		defer response.Body.Close()
		var y struct {
			ID    string `json:"id"`
			Login string `json:"login"`
			Name  string `json:"real_name"`
			Email string `json:"default_email"`
		}
		if err = json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&y); err != nil {
			return identityProfile{}, err
		}
		if response.StatusCode/100 != 2 || y.ID == "" {
			return identityProfile{}, fmt.Errorf("yandex profile returned %s", response.Status)
		}
		name := y.Name
		if name == "" {
			name = y.Login
		}
		return identityProfile{y.ID, y.Email, name}, nil
	case "vk":
		redirectURI = os.Getenv("VK_REDIRECT_URI")
		values.Set("client_id", os.Getenv("VK_CLIENT_ID"))
		values.Set("redirect_uri", redirectURI)
		values.Set("device_id", deviceID)
		values.Set("code_verifier", verifier)
		values.Set("state", state)
		request, err := http.NewRequestWithContext(r.Context(), http.MethodPost, "https://id.vk.ru/oauth2/auth", strings.NewReader(values.Encode()))
		if err != nil {
			return identityProfile{}, err
		}
		request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		response, err := client.Do(request)
		if err != nil {
			return identityProfile{}, err
		}
		defer response.Body.Close()
		var token oauthTokenReply
		if err = json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&token); err != nil {
			return identityProfile{}, err
		}
		if response.StatusCode/100 != 2 || token.AccessToken == "" {
			return identityProfile{}, fmt.Errorf("vk token exchange returned %s", response.Status)
		}
		form := url.Values{"client_id": {os.Getenv("VK_CLIENT_ID")}, "access_token": {token.AccessToken}}
		request, err = http.NewRequestWithContext(r.Context(), http.MethodPost, "https://id.vk.ru/oauth2/user_info", strings.NewReader(form.Encode()))
		if err != nil {
			return identityProfile{}, err
		}
		request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		response, err = client.Do(request)
		if err != nil {
			return identityProfile{}, err
		}
		defer response.Body.Close()
		var v struct {
			User struct {
				ID        json.Number `json:"user_id"`
				Email     string      `json:"email"`
				FirstName string      `json:"first_name"`
				LastName  string      `json:"last_name"`
			} `json:"user"`
		}
		if err = json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&v); err != nil {
			return identityProfile{}, err
		}
		if response.StatusCode/100 != 2 || v.User.ID.String() == "" {
			return identityProfile{}, fmt.Errorf("vk profile returned %s", response.Status)
		}
		return identityProfile{v.User.ID.String(), v.User.Email, strings.TrimSpace(v.User.FirstName + " " + v.User.LastName)}, nil
	case "telegram":
		redirectURI = os.Getenv("TELEGRAM_REDIRECT_URI")
		values.Set("client_id", os.Getenv("TELEGRAM_CLIENT_ID"))
		values.Set("redirect_uri", redirectURI)
		values.Set("client_secret", os.Getenv("TELEGRAM_CLIENT_SECRET"))
		values.Set("code_verifier", verifier)
		request, err := http.NewRequestWithContext(r.Context(), http.MethodPost, "https://oauth.telegram.org/token", strings.NewReader(values.Encode()))
		if err != nil {
			return identityProfile{}, err
		}
		request.SetBasicAuth(os.Getenv("TELEGRAM_CLIENT_ID"), os.Getenv("TELEGRAM_CLIENT_SECRET"))
		request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		response, err := client.Do(request)
		if err != nil {
			return identityProfile{}, err
		}
		defer response.Body.Close()
		var token oauthTokenReply
		if err = json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&token); err != nil {
			return identityProfile{}, err
		}
		if response.StatusCode/100 != 2 || token.IDToken == "" {
			return identityProfile{}, fmt.Errorf("telegram token exchange returned %s", response.Status)
		}
		return verifyTelegramIDToken(r, token.IDToken, os.Getenv("TELEGRAM_CLIENT_ID"), state)
	default:
		return identityProfile{}, errors.New("unsupported provider")
	}
}

func (s *server) findOrCreateIdentity(r *http.Request, provider string, p identityProfile) (int64, error) {
	if p.Subject == "" {
		return 0, errors.New("provider subject is empty")
	}
	tx, err := s.db.BeginTx(r.Context(), nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	var userID int64
	err = tx.QueryRowContext(r.Context(), `SELECT user_id FROM auth_identities WHERE provider=$1 AND subject=$2`, provider, p.Subject).Scan(&userID)
	if err == nil {
		return userID, tx.Commit()
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}
	email := strings.ToLower(strings.TrimSpace(p.Email))
	if email != "" && !validEmailAddress(email) {
		email = ""
	}
	if email != "" {
		err = tx.QueryRowContext(r.Context(), `SELECT id FROM users WHERE lower(email)=lower($1)`, email).Scan(&userID)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return 0, err
		}
		if err == nil {
			return 0, errors.New("email already registered")
		}
	}
	if userID == 0 {
		if email == "" {
			email = provider + "-" + p.Subject + "@oauth.jobly.invalid"
		}
		if len(email) > 255 {
			email = provider + "-" + tokenDigest(p.Subject)[:20] + "@oauth.jobly.invalid"
		}
		password, genErr := randomURLToken(48)
		if genErr != nil {
			return 0, genErr
		}
		hash, hashErr := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
		if hashErr != nil {
			return 0, hashErr
		}
		err = tx.QueryRowContext(r.Context(), `INSERT INTO users(email,password_hash,full_name,email_verified) VALUES($1,$2,$3,true) RETURNING id`, email, string(hash), p.Name).Scan(&userID)
		if err != nil {
			return 0, err
		}
	}
	_, err = tx.ExecContext(r.Context(), `INSERT INTO auth_identities(provider,subject,user_id) VALUES($1,$2,$3)`, provider, p.Subject, userID)
	if err != nil {
		return 0, err
	}
	return userID, tx.Commit()
}

// Telegram ID tokens are verified locally against Telegram's published RS256 keys.
func verifyTelegramIDToken(r *http.Request, raw, clientID, expectedNonce string) (identityProfile, error) {
	parts := strings.Split(raw, ".")
	if len(parts) != 3 {
		return identityProfile{}, errors.New("malformed telegram id_token")
	}
	headerJSON, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return identityProfile{}, err
	}
	var header struct {
		Alg string `json:"alg"`
		Kid string `json:"kid"`
	}
	if err = json.Unmarshal(headerJSON, &header); err != nil || header.Alg != "RS256" {
		return identityProfile{}, errors.New("unsupported telegram token signature")
	}
	request, err := http.NewRequestWithContext(r.Context(), http.MethodGet, "https://oauth.telegram.org/.well-known/jwks.json", nil)
	if err != nil {
		return identityProfile{}, err
	}
	response, err := (&http.Client{Timeout: 8 * time.Second}).Do(request)
	if err != nil {
		return identityProfile{}, err
	}
	defer response.Body.Close()
	var keys struct {
		Keys []struct {
			Kid string `json:"kid"`
			Kty string `json:"kty"`
			N   string `json:"n"`
			E   string `json:"e"`
		} `json:"keys"`
	}
	if err = json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&keys); err != nil {
		return identityProfile{}, err
	}
	var pub *rsa.PublicKey
	for _, key := range keys.Keys {
		if key.Kid != header.Kid || key.Kty != "RSA" {
			continue
		}
		n, e1 := base64.RawURLEncoding.DecodeString(key.N)
		e, e2 := base64.RawURLEncoding.DecodeString(key.E)
		if e1 != nil || e2 != nil {
			return identityProfile{}, errors.New("invalid telegram public key")
		}
		exponent := 0
		for _, b := range e {
			exponent = exponent<<8 | int(b)
		}
		pub = &rsa.PublicKey{N: new(big.Int).SetBytes(n), E: exponent}
		break
	}
	if pub == nil {
		return identityProfile{}, errors.New("telegram signing key not found")
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return identityProfile{}, err
	}
	sum := sha256.Sum256([]byte(parts[0] + "." + parts[1]))
	if err = rsa.VerifyPKCS1v15(pub, crypto.SHA256, sum[:], sig); err != nil {
		return identityProfile{}, err
	}
	claimsJSON, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return identityProfile{}, err
	}
	var claims struct {
		Issuer    string `json:"iss"`
		Subject   string `json:"sub"`
		Audience  any    `json:"aud"`
		Expires   int64  `json:"exp"`
		Nonce     string `json:"nonce"`
		Name      string `json:"name"`
		Preferred string `json:"preferred_username"`
		Given     string `json:"given_name"`
		Family    string `json:"family_name"`
		Email     string `json:"email"`
	}
	if err = json.Unmarshal(claimsJSON, &claims); err != nil {
		return identityProfile{}, err
	}
	audOK := false
	switch aud := claims.Audience.(type) {
	case string:
		audOK = aud == clientID
	case []any:
		for _, item := range aud {
			if item == clientID {
				audOK = true
			}
		}
	}
	if claims.Issuer != "https://oauth.telegram.org" || claims.Subject == "" || claims.Expires < time.Now().Unix() || !audOK || subtle.ConstantTimeCompare([]byte(claims.Nonce), []byte(expectedNonce)) != 1 {
		return identityProfile{}, errors.New("telegram token claims invalid")
	}
	name := claims.Name
	if name == "" {
		name = strings.TrimSpace(claims.Given + " " + claims.Family)
	}
	if name == "" {
		name = claims.Preferred
	}
	if subtle.ConstantTimeCompare([]byte(claims.Issuer), []byte("https://oauth.telegram.org")) != 1 {
		return identityProfile{}, errors.New("invalid telegram issuer")
	}
	return identityProfile{claims.Subject, claims.Email, name}, nil
}

func (s *server) requestPasswordReset(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email string `json:"email"`
	}
	if !decodeAuth(w, r, &in) {
		return
	}
	email := strings.ToLower(strings.TrimSpace(in.Email))
	var userID int64
	err := s.db.QueryRowContext(r.Context(), `SELECT id FROM users WHERE lower(email)=lower($1) AND email_verified=true AND email NOT LIKE '%@oauth.jobly.invalid'`, email).Scan(&userID)
	if err == nil {
		if sendErr := s.issueEmailAction(r, userID, email, "reset", 30*time.Minute); sendErr != nil {
			log.Printf("send password reset: %v", sendErr)
		}
	} else if !errors.Is(err, sql.ErrNoRows) {
		log.Printf("find password reset account: %v", err)
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "if_account_exists_email_sent"})
}

func (s *server) resendVerification(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email string `json:"email"`
	}
	if !decodeAuth(w, r, &in) {
		return
	}
	email := strings.ToLower(strings.TrimSpace(in.Email))
	var userID int64
	err := s.db.QueryRowContext(r.Context(), `SELECT id FROM users WHERE lower(email)=lower($1) AND email_verified=false`, email).Scan(&userID)
	if err == nil {
		if sendErr := s.issueEmailAction(r, userID, email, "verify", 24*time.Hour); sendErr != nil {
			log.Printf("resend verification email: %v", sendErr)
		}
	} else if !errors.Is(err, sql.ErrNoRows) {
		log.Printf("find unverified account: %v", err)
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "if_account_needs_verification_email_sent"})
}

func (s *server) confirmEmail(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Token string `json:"token"`
	}
	if !decodeAuth(w, r, &in) {
		return
	}
	userID, err := s.consumeActionToken(r, in.Token, "verify")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "This confirmation link is invalid or has expired."})
		return
	}
	if _, err = s.db.ExecContext(r.Context(), `UPDATE users SET email_verified=true WHERE id=$1`, userID); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not confirm the email address."})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "email_verified"})
}
func (s *server) resetPassword(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Token    string `json:"token"`
		Password string `json:"password"`
	}
	if !decodeAuth(w, r, &in) {
		return
	}
	if len(in.Password) < 8 || len(in.Password) > 72 {
		writeJSON(w, 400, map[string]string{"error": "Password must be 8 to 72 characters."})
		return
	}
	userID, err := s.consumeActionToken(r, in.Token, "reset")
	if err != nil {
		writeJSON(w, 400, map[string]string{"error": "This link is invalid or has expired."})
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": "Could not update the password."})
		return
	}
	if _, err = s.db.ExecContext(r.Context(), `UPDATE users SET password_hash=$2 WHERE id=$1`, userID, string(hash)); err != nil {
		writeJSON(w, 500, map[string]string{"error": "Could not update the password."})
		return
	}
	_, _ = s.db.ExecContext(r.Context(), `DELETE FROM auth_sessions WHERE user_id=$1`, userID)
	writeJSON(w, 200, map[string]string{"status": "password_updated"})
}

func (s *server) consumeActionToken(r *http.Request, token, purpose string) (int64, error) {
	if token == "" {
		return 0, errors.New("empty token")
	}
	var userID int64
	err := s.db.QueryRowContext(r.Context(), `DELETE FROM email_action_tokens WHERE token_hash=$1 AND purpose=$2 AND expires_at>now() RETURNING user_id`, tokenDigest(token), purpose).Scan(&userID)
	return userID, err
}

func (s *server) issueEmailAction(r *http.Request, userID int64, email, purpose string, ttl time.Duration) error {
	if os.Getenv("SMTP_HOST") == "" {
		return errors.New("SMTP_HOST is not configured")
	}
	var allowed int64
	err := s.db.QueryRowContext(r.Context(), `INSERT INTO email_action_send_limits(user_id,purpose,last_sent_at) VALUES($1,$2,now()) ON CONFLICT(user_id,purpose) DO UPDATE SET last_sent_at=now() WHERE email_action_send_limits.last_sent_at < now()-interval '60 seconds' RETURNING user_id`, userID, purpose).Scan(&allowed)
	if err != nil {
		return errors.New("email action is rate limited or unavailable")
	}
	token, err := randomURLToken(32)
	if err != nil {
		return err
	}
	_, err = s.db.ExecContext(r.Context(), `DELETE FROM email_action_tokens WHERE user_id=$1 AND purpose=$2`, userID, purpose)
	if err != nil {
		return err
	}
	_, err = s.db.ExecContext(r.Context(), `INSERT INTO email_action_tokens(token_hash,user_id,purpose,expires_at) VALUES($1,$2,$3,now()+$4::interval)`, tokenDigest(token), userID, purpose, fmt.Sprintf("%d seconds", int(ttl.Seconds())))
	if err != nil {
		return err
	}
	base := strings.TrimRight(os.Getenv("APP_BASE_URL"), "/")
	if base == "" {
		base = "http://localhost:3000"
	}
	subject := "Confirm your Jobly email address"
	link := base + "/verify-email#token=" + url.QueryEscape(token)
	body := "Open this link to confirm your email address: " + link + "\n\nIf you did not create a Jobly account, ignore this email. This link expires in 24 hours."
	if purpose == "reset" {
		subject = "Reset your Jobly password"
		link = base + "/reset-password#token=" + url.QueryEscape(token)
		body = "Open this link to choose a new password: " + link + "\n\nIf you did not request a password reset, ignore this email. This link expires in 30 minutes."
	}
	return sendSMTP(email, subject, body)
}

func sendSMTP(to, subject, body string) error {
	host := os.Getenv("SMTP_HOST")
	port := os.Getenv("SMTP_PORT")
	if port == "" {
		port = "587"
	}
	addr := host + ":" + port
	from := os.Getenv("SMTP_FROM")
	if from == "" {
		from = os.Getenv("SMTP_USER")
	}
	if !validEmailAddress(from) || !validEmailAddress(to) {
		return errors.New("SMTP sender or recipient email is invalid")
	}
	message := []byte("From: Jobly <" + from + ">\r\nTo: " + to + "\r\nSubject: " + mime.QEncoding.Encode("UTF-8", subject) + "\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n" + body)
	var auth smtp.Auth
	if user := os.Getenv("SMTP_USER"); user != "" {
		auth = smtp.PlainAuth("", user, os.Getenv("SMTP_PASSWORD"), host)
	}
	return smtp.SendMail(addr, auth, from, []string{to}, message)
}
