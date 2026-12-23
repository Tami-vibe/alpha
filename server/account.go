package main

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"net/http"
	"net/mail"
	"os"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

type preferences struct {
	Locations  []string `json:"locations"`
	Industries []string `json:"industries"`
	Interests  []string `json:"interests"`
	Objectives []string `json:"objectives"`
	Indicators []string `json:"indicators"`
}

func (p preferences) valid() bool {
	for _, group := range [][]string{p.Locations, p.Industries, p.Interests, p.Objectives, p.Indicators} {
		if group == nil || len(group) > 30 {
			return false
		}
		for _, item := range group {
			if strings.TrimSpace(item) == "" || len(item) > 256 || strings.ContainsRune(item, 0) {
				return false
			}
		}
	}
	return true
}

type user struct {
	Email       string      `json:"email"`
	Preferences preferences `json:"preferences"`
	Saved       []string    `json:"saved"`
}

func reply(w http.ResponseWriter, u *user) {
	respond(w, 200, map[string]*user{"user": u})
}

func derive(password string, salt []byte) []byte {
	// Fixed 32-byte output is within PBKDF2's supported key size.
	hash, _ := pbkdf2.Key(sha256.New, password, salt, 600000, 32)
	return hash
}

const cookieName = "alpha_session"

func setSession(w http.ResponseWriter, r *http.Request, token string) {
	age := 7 * 24 * 60 * 60
	if token == "" {
		age = -1
	}
	http.SetCookie(w, &http.Cookie{Name: cookieName, Value: token, Path: "/", HttpOnly: true,
		Secure: r.TLS != nil || os.Getenv("PULSE_PUBLIC_ORIGINS") != "", SameSite: http.SameSiteStrictMode, MaxAge: age})
}

func (s *service) authenticate(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	var input struct{ Email, Password string }
	if !decode(w, r, &input) {
		return
	}
	email := strings.ToLower(strings.TrimSpace(input.Email))
	a, err := mail.ParseAddress(email)
	_, domain, _ := strings.Cut(email, "@")
	n := utf8.RuneCountInString(input.Password)
	if err != nil || len(email) > 254 || a.Address != email || !strings.Contains(domain, ".") || n < 12 || n > 128 {
		fail(w, 400, "Use a valid email and a password of 12–128 characters.")
		return
	}
	if !s.allow(w, r, "email:"+email, 10) {
		return
	}
	var id int64
	var u user
	salt := make([]byte, 16)
	var hash []byte
	registration := r.URL.Path == "/api/register"
	// Public registration is gated until ownership verification and recovery exist.
	// Local development remains unchanged. Never expose unverified account creation.
	if registration && os.Getenv("PULSE_PUBLIC_ORIGINS") != "" && os.Getenv("PULSE_REGISTRATION_ENABLED") != "1" {
		fail(w, 403, "Registration is temporarily unavailable.")
		return
	}
	if registration {
		rand.Read(salt)
		hash = derive(input.Password, salt)
	} else {
		err = s.db.QueryRow(ctx, "SELECT id,salt,password_hash FROM pulse_accounts WHERE email=$1", email).Scan(&id, &salt, &hash)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			fail(w, 503, "Login unavailable.")
			return
		}
		// Still run the KDF when this email has no account.
		if subtle.ConstantTimeCompare(derive(input.Password, salt), hash) != 1 || err != nil {
			fail(w, 401, "Incorrect email or password.")
			return
		}
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		fail(w, 503, "Accounts unavailable.")
		return
	}
	defer tx.Rollback(ctx)
	if registration {
		err = tx.QueryRow(ctx, `INSERT INTO pulse_accounts(email,salt,password_hash)
        VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id`, email, salt, hash).Scan(&id)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, 409, "Unable to register this address. Try logging in.")
			return
		}
		if err != nil {
			fail(w, 503, "Registration unavailable.")
			return
		}
	}
	tokenBytes := make([]byte, 32)
	rand.Read(tokenBytes)
	token := base64.RawURLEncoding.EncodeToString(tokenBytes)
	digest := sha256.Sum256([]byte(token))
	if old, err := r.Cookie(cookieName); err == nil {
		oldDigest := sha256.Sum256([]byte(old.Value))
		tx.Exec(ctx, "DELETE FROM pulse_sessions WHERE token_hash=$1", oldDigest[:])
	}
	tx.Exec(ctx, "DELETE FROM pulse_limits WHERE until_at<now(); DELETE FROM pulse_sessions WHERE expires_at<now()")
	err = tx.QueryRow(ctx, `WITH session AS (
        INSERT INTO pulse_sessions(owner_id,token_hash) VALUES ($1,$2) RETURNING owner_id
    ) SELECT email,preferences,saved FROM pulse_accounts JOIN session ON id=owner_id`, id, digest[:]).Scan(&u.Email, &u.Preferences, &u.Saved)
	if err != nil || tx.Commit(ctx) != nil {
		fail(w, 503, "Session unavailable.")
		return
	}
	setSession(w, r, token)
	reply(w, &u)
}

func (s *service) account(w http.ResponseWriter, r *http.Request, route string) {
	ctx := r.Context()
	var id int64
	var u user
	var key [32]byte
	cookie, err := r.Cookie(cookieName)
	if err == nil {
		key = sha256.Sum256([]byte(cookie.Value))
		err = s.db.QueryRow(ctx, `SELECT id,email,preferences,saved FROM pulse_accounts
            JOIN pulse_sessions ON id=owner_id WHERE token_hash=$1 AND expires_at>now()`, key[:]).Scan(&id, &u.Email, &u.Preferences, &u.Saved)
	}
	if errors.Is(err, http.ErrNoCookie) || errors.Is(err, pgx.ErrNoRows) {
		if route == "GET /api/session" {
			reply(w, nil)
		} else {
			fail(w, 401, "Log in to continue.")
		}
		return
	}
	if err != nil {
		fail(w, 503, "Account unavailable.")
		return
	}

	switch route {
	case "GET /api/export", "GET /api/session":
		// Return personal records inline. Account data never requires a file.
	case "GET /api/market":
		serveMarket(w, r)
		return
	case "PUT /api/preferences":
		var p preferences
		if !decode(w, r, &p) {
			return
		}
		if !p.valid() {
			fail(w, 400, "Invalid preferences.")
			return
		}
		err = s.db.QueryRow(ctx, "UPDATE pulse_accounts SET preferences=$2 WHERE id=$1 RETURNING preferences,saved", id, p).Scan(&u.Preferences, &u.Saved)
	case "PUT /api/saved":
		var input struct {
			ID    string
			Saved *bool
		}
		if !decode(w, r, &input) {
			return
		}
		if input.ID == "" || input.Saved == nil {
			fail(w, 400, "Select a market observation.")
			return
		}
		if *input.Saved {
			rows, err := market()
			if err != nil {
				fail(w, 503, "Market data unavailable.")
				return
			}
			found := false
			for _, row := range rows {
				if row.ID == input.ID {
					found = true
					break
				}
			}
			if !found {
				fail(w, 400, "Unknown observation.")
				return
			}
		}
		err = s.db.QueryRow(ctx, `UPDATE pulse_accounts SET saved=CASE WHEN $3 THEN array_append(array_remove(saved,$2),$2)
            ELSE array_remove(saved,$2) END WHERE id=$1 AND (NOT $3 OR cardinality(saved)<500 OR $2=ANY(saved))
            RETURNING saved,preferences`, id, input.ID, *input.Saved).Scan(&u.Saved, &u.Preferences)
		if errors.Is(err, pgx.ErrNoRows) {
			fail(w, 409, "Remove a saved observation before adding another.")
			return
		}
	case "DELETE /api/account", "POST /api/logout":
		if route == "DELETE /api/account" {
			var input struct{ Password string }
			if !decode(w, r, &input) || !s.allow(w, r, "delete:"+u.Email, 5) {
				return
			}
			var salt, hash []byte
			err = s.db.QueryRow(ctx, "SELECT salt,password_hash FROM pulse_accounts WHERE id=$1", id).Scan(&salt, &hash)
			if err != nil || subtle.ConstantTimeCompare(derive(input.Password, salt), hash) != 1 {
				fail(w, 403, "Confirm your password.")
				return
			}
			_, err = s.db.Exec(ctx, "DELETE FROM pulse_accounts WHERE id=$1", id)
		} else {
			_, err = s.db.Exec(ctx, "DELETE FROM pulse_sessions WHERE token_hash=$1", key[:])
		}
		if err != nil {
			fail(w, 503, "Account update failed.")
			return
		}
		setSession(w, r, "")
		reply(w, nil)
		return
	default:
		fail(w, 404, "Unknown request.")
		return
	}
	if err != nil {
		fail(w, 503, "Update unavailable.")
		return
	}
	reply(w, &u)
}
