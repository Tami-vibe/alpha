package platform

import (
	"encoding/json"
	"net/http"
)

// A private snapshot can be restored by the same owner on the issuing installation.
type projectSnapshot struct {
	Version  int     `json:"version"`
	Name     string  `json:"name"`
	Source   string  `json:"sourceProject"`
	Revision int     `json:"revision"`
	Site     Website `json:"website"`
}
type backupEnvelope struct {
	Snapshot  projectSnapshot `json:"snapshot"`
	Signature string          `json:"signature"`
}

func (s *store) backupSignature(user string, p projectSnapshot) string {
	return signature(s.config.GatewayKey, "alphabeta/project-backup/v1\x00"+user+"\x00"+string(raw(p)))
}
func (s *store) downloadBackup(w http.ResponseWriter, r *http.Request) error {
	d, err := read(r.Context(), s.db, r.PathValue("id"), owner(r), 0, false)
	if err != nil {
		return err
	}
	p := projectSnapshot{1, d.Name, d.ID, d.Revision, d.Website}
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("Content-Disposition", `attachment; filename="alphabeta-`+d.ID+`.project.json"`)
	writeJSON(w, 200, backupEnvelope{p, s.backupSignature(owner(r), p)})
	return nil
}
func (s *store) restoreBackup(w http.ResponseWriter, r *http.Request) error {
	var env backupEnvelope
	if err := decode(r, &env); err != nil {
		return err
	}
	p := env.Snapshot
	if p.Version != 1 || p.Revision < 1 || !matches(env.Signature, s.backupSignature(owner(r), p)) {
		return problem(422, "Invalid backup for this account or installation.")
	}
	if _, err := publicWebsite(p.Site, "hosted"); err != nil {
		return err
	}
	if data, err := json.Marshal(p.Site); err != nil || len(data) > maxRevisionBytes {
		return problem(422, "Unsupported document size.")
	}
	return s.insertImport(w, r, p.Site, p.Name, "restore-"+env.Signature)
}
