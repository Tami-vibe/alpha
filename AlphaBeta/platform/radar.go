package platform

import (
	"compress/gzip"
	"database/sql"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"math"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed radarui/*
var radarFiles embed.FS
var radarTemplate = template.Must(template.ParseFS(radarFiles, "radarui/pages.html"))

type radarSiteFacts struct {
	ShortName, Email, HeroCaption string
	Partners                      []string
	Benefits                      []Entry
}
type radarListing struct {
	SiteFacts                                              radarSiteFacts
	ID, Name, Address, Postcode, Phone, Website, SourceURL string
	Lat, Lon, Distance                                     float64
	Managed, Confirmed                                     bool
	Comune, ServiceLabel, Subtype, Tier                    string
	RoadsideKM                                             float64
}
type radarDataset struct {
	Listings  []radarListing
	Postcodes map[string][2]float64
}
type radarOwner struct{ ListingID, PasswordHash string }
type radarBinding struct {
	Confirmed                          bool
	RoadsideKM                         float64
	ProjectID, PublishedURL, ReportKey string
}
type radarConfig struct {
	Origin, Key string
	Accounts    map[string]radarOwner
	Listings    map[string]radarBinding
}
type radarApp struct {
	siteMu     sync.Mutex
	siteCache  map[string]radarOutput
	siteDist   string
	db         *sql.DB
	config     radarConfig
	data       radarDataset
	secure     bool
	loginLimit *loginLimiter
}
type radarPage struct {
	Page, CSRF, Nonce, Service, Location, Error, Notice, Kind string
	Total                                                     int
	MapOpen, HasDraft, HasSite                                bool
	PointsURL, Next, Lat, Lon                                 string
	Rows                                                      []radarListing
	Shop                                                      radarListing
	Events                                                    []radarEvent
	Totals                                                    map[string]int
}

func radarData() (radarDataset, error) {
	var d radarDataset
	raw, err := radarFiles.ReadFile("radarui/milan.json")
	if err == nil {
		err = json.Unmarshal(raw, &d)
	}
	for i := range d.Listings {
		d.Listings[i].Managed = true
		if d.Listings[i].Comune == "" {
			d.Listings[i].Comune = "Milano"
			d.Listings[i].ServiceLabel = "Body shops & car glass"
		}
	}
	return d, err
}

func InitRadar(dir string) error {
	data, err := radarData()
	if err != nil {
		return err
	}
	if err = os.MkdirAll(filepath.Dir(dir), 0700); err != nil {
		return err
	}
	// Publish both files together, without replacing an existing pilot.
	temp, err := os.MkdirTemp(filepath.Dir(dir), ".radar-init-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(temp)
	c := radarConfig{Origin: "http://127.0.0.1:8098", Key: token(), Accounts: map[string]radarOwner{}, Listings: map[string]radarBinding{}}
	var access strings.Builder
	for i, s := range data.Listings {
		user := fmt.Sprintf("pilot-%d", i+1)
		pass := token()
		hash, err := HashPassword(pass)
		if err != nil {
			return err
		}
		c.Accounts[user] = radarOwner{s.ID, hash}
		c.Listings[s.ID] = radarBinding{}
		fmt.Fprintf(&access, "%s\nUsername: %s\nPassword: %s\n\n", s.Name, user, pass)
	}
	raw, err := json.MarshalIndent(c, "", "  ")
	if err != nil {
		return err
	}
	if err = os.WriteFile(filepath.Join(temp, "config.json"), raw, 0600); err != nil {
		return err
	}
	if err = os.WriteFile(filepath.Join(temp, "accounts.txt"), []byte(access.String()), 0600); err != nil {
		return err
	}
	if _, err = os.Stat(dir); !errors.Is(err, os.ErrNotExist) {
		return errors.New("Radar state directory already exists or is inaccessible")
	}
	return os.Rename(temp, dir)
}
func openRadar(dir string) (*radarApp, error) {
	raw, err := os.ReadFile(filepath.Join(dir, "config.json"))
	if err != nil {
		return nil, err
	}
	a := &radarApp{siteDist: "automotive/dist", siteCache: make(map[string]radarOutput), loginLimit: newLoginLimiter(time.Now)}
	if err = json.Unmarshal(raw, &a.config); err != nil {
		return nil, err
	}
	origin, err := url.Parse(a.config.Origin)
	if err != nil || origin.Host == "" || origin.User != nil || origin.Scheme+"://"+origin.Host != a.config.Origin || len(a.config.Key) < 32 {
		return nil, errors.New("invalid Radar origin or signing key")
	}
	a.secure = origin.Scheme == "https"
	if !a.secure && !(origin.Scheme == "http" && net.ParseIP(origin.Hostname()).IsLoopback()) {
		return nil, errors.New("Radar requires HTTPS outside loopback")
	}
	a.data, err = radarData()
	if err != nil {
		return nil, err
	}
	f, err := radarFiles.Open("radarui/directory.json.gz")
	if err != nil {
		return nil, err
	}
	defer f.Close()
	zipped, err := gzip.NewReader(f)
	if err != nil {
		return nil, err
	}
	defer zipped.Close()
	var directory []radarListing
	if err = json.NewDecoder(zipped).Decode(&directory); err != nil {
		return nil, err
	}
	a.data.Listings = append(a.data.Listings, directory...)
	known := map[string]bool{}
	reportKeys := map[string]bool{}
	for i := range a.data.Listings {
		s := &a.data.Listings[i]
		known[s.ID] = true
		s.SourceURL = s.Website
		binding := a.config.Listings[s.ID]
		if binding.RoadsideKM < 0 || binding.RoadsideKM > 100 || (!binding.Confirmed && binding.RoadsideKM != 0) {
			return nil, errors.New("invalid roadside coverage")
		}
		s.Confirmed = binding.Confirmed
		s.RoadsideKM = binding.RoadsideKM
		if binding.PublishedURL != "" || binding.ProjectID != "" || binding.ReportKey != "" {
			u, e := url.Parse(binding.PublishedURL)
			if e != nil || u.Host == "" || u.Scheme != "https" || u.User != nil || !radarNonce.MatchString(binding.ProjectID) {
				return nil, errors.New("invalid published site binding")
			}
			if key := binding.ReportKey; key != "" {
				if len(key) < 32 || reportKeys[key] {
					return nil, errors.New("use a unique reporting key per site")
				}
				reportKeys[key] = true
			}
			s.Website = binding.PublishedURL
		}
	}
	for id := range a.config.Listings {
		if !known[id] {
			return nil, errors.New("unknown listing binding")
		}
	}
	for _, o := range a.config.Accounts {
		if _, ok := parseArgon2id(o.PasswordHash); !ok || !known[o.ListingID] {
			return nil, errors.New("invalid Radar owner binding")
		}
	}
	a.db, err = sql.Open("sqlite", filepath.Join(dir, "radar.sqlite"))
	if err != nil {
		return nil, err
	}
	a.db.SetMaxOpenConns(1)
	_, err = a.db.Exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS listings(id TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY,listing TEXT NOT NULL REFERENCES listings(id),kind TEXT NOT NULL,nonce TEXT NOT NULL,at INTEGER NOT NULL DEFAULT(unixepoch()),contact TEXT NOT NULL DEFAULT '',body TEXT NOT NULL DEFAULT '',handled INTEGER NOT NULL DEFAULT 0,UNIQUE(listing,kind,nonce));
 CREATE INDEX IF NOT EXISTS radar_listing_activity ON activity(listing,id DESC);
 CREATE TABLE IF NOT EXISTS radar_sites(listing TEXT PRIMARY KEY REFERENCES listings(id), draft BLOB NOT NULL, revision TEXT NOT NULL, published BLOB);
 CREATE TABLE IF NOT EXISTS limits(bucket TEXT PRIMARY KEY,window INTEGER NOT NULL,n INTEGER NOT NULL);`)
	if err == nil {
		tx, e := a.db.Begin()
		if e != nil {
			a.db.Close()
			return nil, e
		}
		defer tx.Rollback()
		for _, s := range a.data.Listings {
			if _, err = tx.Exec("INSERT OR IGNORE INTO listings VALUES(?)", s.ID); err != nil {
				break
			}
		}
		if err == nil {
			err = tx.Commit()
		}
	}
	if err != nil {
		a.db.Close()
		return nil, err
	}
	return a, nil
}
func ServeRadar(dir, listen string) error {
	a, err := openRadar(dir)
	if err != nil {
		return err
	}
	defer a.db.Close()
	if !a.secure {
		host, _, e := net.SplitHostPort(listen)
		if e != nil || !net.ParseIP(host).IsLoopback() {
			return errors.New("local demo must bind to loopback")
		}
	}
	for _, f := range radarAssets {
		if _, err := os.Stat(f); err != nil {
			return err
		}
	}
	srv := http.Server{Addr: listen, Handler: a.handler(), ReadHeaderTimeout: 4 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 23 * time.Second, IdleTimeout: 30 * time.Second}
	return srv.ListenAndServe()
}

var radarAssets = map[string]string{
	"leaflet.js": "automotive/node_modules/leaflet/dist/leaflet.js", "leaflet.css": "automotive/node_modules/leaflet/dist/leaflet.css",
	"location.js": "automotive/src/lib/location.js", "garage.jpg": "automotive/src/assets/photos/atelier-bay.jpg",
	"photo-license.txt": "automotive/public/licenses/workshop-photography.txt", "leaflet-license.txt": "automotive/public/licenses/Leaflet.txt",
}

func (a *radarApp) shop(id string) (radarListing, bool) {
	for _, s := range a.data.Listings {
		if s.ID == id {
			return s, true
		}
	}
	return radarListing{}, false
}
func radarDistance(lat, lon float64, s radarListing) float64 {
	const rad = math.Pi / 180
	h := math.Pow(math.Sin((s.Lat-lat)*rad/2), 2) + math.Cos(lat*rad)*math.Cos(s.Lat*rad)*math.Pow(math.Sin((s.Lon-lon)*rad/2), 2)
	return 12742 * math.Asin(math.Sqrt(math.Min(1, h)))
}
func (a *radarApp) search(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	p := radarPage{Page: "search", Service: q.Get("service"), Location: strings.TrimSpace(q.Get("place"))}
	if p.Service == "" {
		p.Service = "all"
	}
	pos := [2]float64{45.4642, 9.1900}
	p.Kind = "Milan centre"
	switch {
	case q.Has("lat") || q.Has("lon"):
		lat, e := strconv.ParseFloat(q.Get("lat"), 64)
		lon, f := strconv.ParseFloat(q.Get("lon"), 64)
		if e != nil || f != nil || math.IsNaN(lat) || math.IsNaN(lon) || math.Abs(lat) > 90 || math.Abs(lon) > 180 {
			p.Error = "Choose a Milan postcode or share your location again."
		} else {
			pos = [2]float64{lat, lon}
			p.Kind = "your location"
			p.Lat = q.Get("lat")
			p.Lon = q.Get("lon")
			p.Location = ""
		}
	case p.Location != "" && !strings.EqualFold(p.Location, "Milan") && !strings.EqualFold(p.Location, "Milano"):
		var ok bool
		pos, ok = a.data.Postcodes[p.Location]
		if !ok {
			p.Error = "Enter a supported Milan postcode, such as 20121."
		} else {
			p.Kind = "postcode " + p.Location + " (approx.)"
		}
	}
	if p.Service != "all" && p.Service != "repair" && p.Service != "glass" && p.Service != "roadside" {
		p.Error = "Choose a listed service."
	}
	if p.Error == "" {
		for _, s := range a.data.Listings {
			if p.Service == "glass" && s.Subtype != "Car glass" && s.Subtype != "Bodywork & glass" {
				continue
			}
			if p.Service == "repair" && !strings.Contains(s.ServiceLabel, "repair") && !strings.Contains(s.ServiceLabel, "Body shops") {
				continue
			}
			s.Distance = radarDistance(pos[0], pos[1], s)
			if s.Distance > 30 || p.Service == "roadside" && (!s.Confirmed || s.RoadsideKM <= 0 || s.Distance > s.RoadsideKM) {
				continue
			}
			p.Rows = append(p.Rows, s)
		}
		sort.Slice(p.Rows, func(i, j int) bool { return p.Rows[i].Distance < p.Rows[j].Distance })
	}
	p.Total = len(p.Rows)
	if r.URL.Path == "/radar/points" {
		type marker struct {
			Lat  float64 `json:"lat"`
			Lon  float64 `json:"lon"`
			Name string  `json:"name"`
			Href string  `json:"href"`
		}
		points := make([]marker, 0, len(p.Rows))
		for _, s := range p.Rows {
			points = append(points, marker{s.Lat, s.Lon, s.Name, "/listing/" + s.ID})
		}
		writeJSON(w, 200, map[string]any{"points": points, "centre": pos})
		return
	}
	p.MapOpen = q.Get("view") == "map"
	p.PointsURL = "/radar/points?" + q.Encode()
	start, _ := strconv.Atoi(q.Get("offset"))
	if start < 0 || start >= len(p.Rows) {
		start = 0
	}
	end := min(start+15, len(p.Rows))
	if end < len(p.Rows) {
		q.Set("offset", strconv.Itoa(end))
		p.Next = "/?" + q.Encode()
	}
	p.Rows = p.Rows[start:end]
	a.render(w, r, p)
}

func (s radarListing) Callable() bool {
	return s.Phone != "" && (!strings.Contains(strings.ToLower(s.ServiceLabel), "roadside") || s.Confirmed && s.RoadsideKM > 0)
}
