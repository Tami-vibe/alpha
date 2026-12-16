package platform

import (
	"bytes"
	"database/sql"
	"errors"
	"net/http"
	"net/mail"
	"regexp"
	"slices"
	"strings"
)

// Only the projects service may bind a public site to a local test sink.
func (s *store) outputIdentity(d *Document, published bool) {
	d.PublicID = d.ID
	d.Public = published
	if published && routed(d.Website) {
		d.PublicBase = strings.TrimRight(s.config.SiteOrigin, "/") + "/s/" + d.ID + "/"
	}
	if published && s.config.SiteOrigin != "" && len(s.config.TestSinkOrigins[d.ID]) > 0 && acceptsRequests(d.Website) {
		d.RequestEndpoint = s.config.SiteOrigin + "/s/" + d.ID + "/requests"
	}
}
func acceptsRequests(s Website) bool {
	for _, p := range s.Pages {
		for _, b := range p.Sections {
			if b.Type == "estimate" && !b.Hidden {
				return true
			}
		}
	}
	return false
}

type leadRequest struct {
	Version     int    `json:"version"`
	RequestID   string `json:"requestId"`
	Name        string `json:"name"`
	Phone       string `json:"phone"`
	Email       string `json:"email"`
	Description string `json:"description"`
	Consent     bool   `json:"consent"`
}

var phoneNumber = regexp.MustCompile(`^\+?[0-9 ()-]{6,25}$`)

func (in leadRequest) valid() bool {
	if in.Version != 1 || !in.Consent || !requestKey.MatchString(in.RequestID) || strings.TrimSpace(in.Name) == "" || len(in.Name) > 160 || strings.TrimSpace(in.Description) == "" || len(in.Description) > 4096 {
		return false
	}
	if in.Email != "" {
		a, err := mail.ParseAddress(in.Email)
		if err != nil || a.Address != in.Email || len(in.Email) > 254 {
			return false
		}
	}
	if in.Phone != "" && (!phoneNumber.MatchString(in.Phone) || len(strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' {
			return r
		}
		return -1
	}, in.Phone)) < 6) {
		return false
	}
	return in.Email != "" || in.Phone != ""
}
func (s *store) receiveRequest(w http.ResponseWriter, r *http.Request) error {
	id, origin := r.PathValue("id"), r.Header.Get("Origin")
	allowed := s.config.TestSinkOrigins[id]
	if len(allowed) == 0 {
		return problem(503, "Delivery is unavailable.")
	}
	w.Header().Set("Vary", "Origin")
	if origin == "" || origin == "null" || (origin != s.config.SiteOrigin && !slices.Contains(allowed, origin)) {
		return problem(403, "Origin is not configured.")
	}
	w.Header().Set("Access-Control-Allow-Origin", origin)
	w.Header().Set("Cache-Control", "no-store")
	if r.Method == "OPTIONS" {
		w.Header().Set("Access-Control-Allow-Methods", "POST")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		w.WriteHeader(204)
		return nil
	}
	var in leadRequest
	r.Body = http.MaxBytesReader(w, r.Body, 16384)
	if err := decode(r, &in); err != nil {
		return err
	}
	if !in.valid() {
		return problem(422, "Check contact details, request and consent.")
	}
	tx, err := s.db.BeginTx(r.Context(), nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	d, err := read(r.Context(), tx, id, "", 0, true)
	if err != nil {
		return err
	}
	if !acceptsRequests(d.Website) {
		return problem(409, "Requests are disabled.")
	}
	var prev []byte
	payload := raw(in)
	err = tx.QueryRow("SELECT payload FROM test_requests WHERE project=? AND request_id=?", id, in.RequestID).Scan(&prev)
	switch {
	case err == nil:
		if !bytes.Equal(prev, payload) {
			return problem(409, "Request ID already used.")
		}
	case errors.Is(err, sql.ErrNoRows):
		var count int
		if err = tx.QueryRow("SELECT count(*) FROM test_requests WHERE project=? AND received>=unixepoch()-86400", id).Scan(&count); err != nil {
			return err
		}
		if count >= 100 {
			w.Header().Set("Retry-After", "86400")
			return problem(429, "Daily test sink limit reached.")
		}
		if _, err = tx.Exec("INSERT INTO test_requests(project,owner,request_id,payload) VALUES(?,?,?,?)", id, d.Owner, in.RequestID, payload); err != nil {
			return err
		}
	default:
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	writeJSON(w, 200, map[string]string{"state": "received-by-test-sink", "requestId": in.RequestID})
	return nil
}
