package main

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

type authInput struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	FullName string `json:"fullName"`
}

type authUser struct {
	ID       int64  `json:"id"`
	Email    string `json:"email"`
	FullName string `json:"fullName"`
}

func (s *server) register(w http.ResponseWriter, r *http.Request) {
	var in authInput
	if !decodeAuth(w, r, &in) {
		return
	}
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	in.FullName = strings.TrimSpace(in.FullName)
	if !validEmailAddress(in.Email) || len(in.Email) > 255 || len(in.Password) < 8 || len(in.Password) > 72 || len(in.FullName) < 2 || len(in.FullName) > 255 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Enter a valid name and email; password must be 8–72 characters."})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		log.Printf("hash registration password: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not create the account."})
		return
	}

	var user authUser
	verified := os.Getenv("AUTH_REQUIRE_EMAIL_VERIFICATION") == "true"
	err = s.db.QueryRowContext(
		r.Context(),
		`INSERT INTO users(email,password_hash,full_name,email_verified) VALUES($1,$2,$3,$4) RETURNING id,email,full_name`,
		in.Email,
		string(hash),
		in.FullName,
		!verified,
	).Scan(&user.ID, &user.Email, &user.FullName)
	if err != nil {
		if strings.Contains(err.Error(), "users_email_key") {
			writeJSON(w, http.StatusConflict, map[string]string{"error": "An account with this email already exists."})
			return
		}
		log.Printf("register user: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not create the account."})
		return
	}

	if verified {
		if err = s.issueEmailAction(r, user.ID, user.Email, "verify", 24*time.Hour); err != nil {
			log.Printf("send verification email: %v", err)
			_, _ = s.db.ExecContext(r.Context(), `DELETE FROM users WHERE id=$1`, user.ID)
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "Account created, but the verification email could not be sent. Check SMTP settings."})
			return
		}
		writeJSON(w, http.StatusCreated, map[string]any{"user": user, "verificationRequired": true})
		return
	}
	if err = s.createSession(w, r, user.ID); err != nil {
		log.Printf("create session: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not start a session."})
		return
	}
	writeJSON(w, http.StatusCreated, user)
}

func (s *server) login(w http.ResponseWriter, r *http.Request) {
	var in authInput
	if !decodeAuth(w, r, &in) {
		return
	}
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))

	var user authUser
	var hash string
	var verified bool
	err := s.db.QueryRowContext(
		r.Context(),
		`SELECT id,email,COALESCE(full_name,''),password_hash,email_verified FROM users WHERE email=$1`,
		in.Email,
	).Scan(&user.ID, &user.Email, &user.FullName, &hash, &verified)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && bcrypt.CompareHashAndPassword([]byte(hash), []byte(in.Password)) != nil) {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Incorrect email or password."})
		return
	}
	if err != nil {
		log.Printf("find login user: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not verify the sign-in details."})
		return
	}
	if !verified {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "Confirm your email using the link we sent you."})
		return
	}

	if err := s.createSession(w, r, user.ID); err != nil {
		log.Printf("create session: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not start a session."})
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func decodeAuth(w http.ResponseWriter, r *http.Request, in any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(in); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Please check the form details."})
		return false
	}
	return true
}

func (s *server) createSession(w http.ResponseWriter, r *http.Request, userID int64) error {
	var tokenBytes [32]byte
	if _, err := rand.Read(tokenBytes[:]); err != nil {
		return err
	}

	token := hex.EncodeToString(tokenBytes[:])
	sum := sha256.Sum256([]byte(token))
	expires := time.Now().Add(30 * 24 * time.Hour)
	_, err := s.db.ExecContext(
		r.Context(),
		`INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)`,
		hex.EncodeToString(sum[:]),
		userID,
		expires,
	)
	if err != nil {
		return err
	}

	http.SetCookie(w, &http.Cookie{
		Name:     "jobly_session",
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		Secure:   os.Getenv("COOKIE_SECURE") == "true",
		SameSite: http.SameSiteLaxMode,
		Expires:  expires,
		MaxAge:   int((30 * 24 * time.Hour).Seconds()),
	})
	return nil
}

func (s *server) logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie("jobly_session"); err == nil {
		sum := sha256.Sum256([]byte(cookie.Value))
		if _, err := s.db.ExecContext(r.Context(), `DELETE FROM auth_sessions WHERE token_hash=$1`, hex.EncodeToString(sum[:])); err != nil {
			log.Printf("delete auth session: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not end the session."})
			return
		}
	}
	http.SetCookie(w, &http.Cookie{
		Name:     "jobly_session",
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
	})
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *server) me(w http.ResponseWriter, r *http.Request) {
	user, err := s.sessionUser(r)
	if errors.Is(err, sql.ErrNoRows) {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Sign-in required."})
		return
	}
	if err != nil {
		log.Printf("read auth session: %v", err)
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not check the session."})
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (s *server) requireAuth(next http.HandlerFunc) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := s.sessionUser(r); errors.Is(err, sql.ErrNoRows) {
			writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Sign-in required."})
			return
		} else if err != nil {
			log.Printf("validate auth session: %v", err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not check the session."})
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *server) sessionUser(r *http.Request) (authUser, error) {
	cookie, err := r.Cookie("jobly_session")
	if err != nil {
		return authUser{}, sql.ErrNoRows
	}

	sum := sha256.Sum256([]byte(cookie.Value))
	var user authUser
	err = s.db.QueryRowContext(
		r.Context(),
		`SELECT u.id,u.email,COALESCE(u.full_name,'') FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()`,
		hex.EncodeToString(sum[:]),
	).Scan(&user.ID, &user.Email, &user.FullName)
	return user, err
}
