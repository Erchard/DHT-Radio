package httpapi

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/Erchard/DHT-Radio/services/core/internal/floor"
	"github.com/Erchard/DHT-Radio/services/core/internal/media"
	"github.com/Erchard/DHT-Radio/services/core/internal/store"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

type Server struct {
	Store  *store.Store
	Floor  *floor.Coordinator
	Media  *media.Adapter
	Hub    *Hub
}

func NewServer(st *store.Store, fl *floor.Coordinator, med *media.Adapter, hub *Hub) http.Handler {
	s := &Server{Store: st, Floor: fl, Media: med, Hub: hub}
	r := chi.NewRouter()
	r.Use(middleware.RequestID, middleware.RealIP, middleware.Logger, middleware.Recoverer)
	r.Use(cors)

	r.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	r.Route("/api/v1", func(api chi.Router) {
		api.Post("/auth/register", s.register)
		api.Post("/auth/login", s.login)
		api.Get("/spaces", s.listSpaces)
		api.Post("/spaces", s.createSpace)
		api.Get("/spaces/{spaceID}/floor", s.floorSnapshot)
		api.Post("/spaces/{spaceID}/floor/request", s.floorRequest)
		api.Post("/spaces/{spaceID}/floor/release", s.floorRelease)
		api.Post("/spaces/{spaceID}/media/token", s.mediaToken)
		api.Post("/reports", s.createReport)
		api.Get("/admin/cases", s.adminCases)
		api.Get("/me/entitlement", s.entitlement)
		api.Get("/marketplace/space-ids", s.marketplace)
		api.Get("/ws", s.Hub.ServeWS)
	})
	return r
}

func cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", r.Header.Get("Origin"))
		if w.Header().Get("Access-Control-Allow-Origin") == "" {
			w.Header().Set("Access-Control-Allow-Origin", "*")
		}
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		w.Header().Set("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Server) listSpaces(w http.ResponseWriter, _ *http.Request) {
	rows, err := s.Store.DB.Query(`SELECT id, space_id, name, type, member_count FROM spaces ORDER BY space_id`)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()
	type space struct {
		ID      string `json:"id"`
		SpaceID string `json:"spaceId"`
		Name    string `json:"name"`
		Type    string `json:"type"`
		Count   int    `json:"count"`
	}
	out := []space{}
	for rows.Next() {
		var sp space
		if err := rows.Scan(&sp.ID, &sp.SpaceID, &sp.Name, &sp.Type, &sp.Count); err != nil {
			writeJSON(w, 500, map[string]string{"error": err.Error()})
			return
		}
		out = append(out, sp)
	}
	writeJSON(w, 200, map[string]any{"spaces": out})
}

func (s *Server) createSpace(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name string `json:"name"`
		Type string `json:"type"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || len(strings.TrimSpace(body.Name)) < 3 {
		writeJSON(w, 400, map[string]string{"error": "invalid body"})
		return
	}
	if body.Type == "" {
		body.Type = "Open"
	}
	id := "sp-" + uuid.NewString()
	spaceID := uuid.NewString()[:6]
	now := time.Now().UTC().Format(time.RFC3339)
	_, err := s.Store.DB.Exec(
		`INSERT INTO spaces(id, space_id, name, type, member_count, created_at) VALUES(?,?,?,?,1,?)`,
		id, spaceID, strings.TrimSpace(body.Name), body.Type, now,
	)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": err.Error()})
		return
	}
	_, _ = s.Store.DB.Exec(`INSERT INTO floor_leases(space_id, epoch, updated_at) VALUES(?,?,?)`, spaceID, 1, now)
	writeJSON(w, 201, map[string]any{
		"id": id, "spaceId": spaceID, "name": body.Name, "type": body.Type, "count": 1,
	})
}

func (s *Server) floorSnapshot(w http.ResponseWriter, r *http.Request) {
	g, err := s.Floor.Snapshot(chi.URLParam(r, "spaceID"))
	if err != nil {
		writeJSON(w, 404, map[string]string{"error": "space not found"})
		return
	}
	writeJSON(w, 200, g)
}

func (s *Server) floorRequest(w http.ResponseWriter, r *http.Request) {
	spaceID := chi.URLParam(r, "spaceID")
	var body struct {
		Mode   string `json:"mode"`
		UserID string `json:"userId"`
		Handle string `json:"handle"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	if body.Mode == "" {
		body.Mode = "voice"
	}
	if body.UserID == "" {
		body.UserID = "anon-" + uuid.NewString()[:8]
	}
	if body.Handle == "" {
		body.Handle = "guest"
	}
	g, err := s.Floor.Request(spaceID, body.UserID, body.Handle, body.Mode)
	if err != nil && err != floor.ErrBusy {
		writeJSON(w, 500, map[string]string{"error": err.Error()})
		return
	}
	if g.Granted {
		tok := s.Media.Issue(media.TokenRequest{
			Identity:   body.UserID,
			Room:       "hc-" + spaceID,
			CanPublish: true,
			CanSub:     true,
			Video:      body.Mode == "video_voice",
		})
		g.LiveKitToken = tok.Token
		s.Hub.Broadcast(spaceID, map[string]any{"type": "floor.granted", "payload": g})
	} else {
		s.Hub.Broadcast(spaceID, map[string]any{"type": "floor.denied", "payload": g})
	}
	writeJSON(w, 200, g)
}

func (s *Server) floorRelease(w http.ResponseWriter, r *http.Request) {
	spaceID := chi.URLParam(r, "spaceID")
	var body struct {
		UserID string `json:"userId"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	if body.UserID == "" {
		body.UserID = "unknown"
	}
	if err := s.Floor.Release(spaceID, body.UserID); err != nil {
		writeJSON(w, 500, map[string]string{"error": err.Error()})
		return
	}
	s.Hub.Broadcast(spaceID, map[string]any{"type": "floor.released", "payload": map[string]string{"spaceId": spaceID}})
	writeJSON(w, 200, map[string]string{"status": "ok"})
}

func (s *Server) mediaToken(w http.ResponseWriter, r *http.Request) {
	spaceID := chi.URLParam(r, "spaceID")
	var body struct {
		UserID     string `json:"userId"`
		CanPublish bool   `json:"canPublish"`
		Video      bool   `json:"video"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	if body.UserID == "" {
		body.UserID = "listener"
	}
	// Enforce floor: publish only for current holder.
	snap, _ := s.Floor.Snapshot(spaceID)
	canPublish := body.CanPublish && snap.Granted && snap.HolderID == body.UserID
	tok := s.Media.Issue(media.TokenRequest{
		Identity:   body.UserID,
		Room:       "hc-" + spaceID,
		CanPublish: canPublish,
		CanSub:     true,
		Video:      body.Video && canPublish,
	})
	writeJSON(w, 200, tok)
}

func (s *Server) createReport(w http.ResponseWriter, r *http.Request) {
	var body struct {
		SpaceID      string `json:"spaceId"`
		TargetUserID string `json:"targetUserId"`
		Reason       string `json:"reason"`
		ReporterID   string `json:"reporterId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.SpaceID == "" || body.Reason == "" {
		writeJSON(w, 400, map[string]string{"error": "invalid body"})
		return
	}
	id := uuid.NewString()
	now := time.Now().UTC().Format(time.RFC3339)
	_, err := s.Store.DB.Exec(
		`INSERT INTO reports(id, space_id, target_user_id, reporter_id, reason, status, created_at) VALUES(?,?,?,?,?,'open',?)`,
		id, body.SpaceID, body.TargetUserID, body.ReporterID, body.Reason, now,
	)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, 201, map[string]any{"id": id, "status": "open"})
}

func (s *Server) adminCases(w http.ResponseWriter, _ *http.Request) {
	rows, err := s.Store.DB.Query(`SELECT id, space_id, target_user_id, reason, status, created_at FROM reports ORDER BY created_at DESC LIMIT 100`)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()
	type item struct {
		ID           string `json:"id"`
		SpaceID      string `json:"spaceId"`
		TargetUserID string `json:"targetUserId"`
		Reason       string `json:"reason"`
		Status       string `json:"status"`
		CreatedAt    string `json:"createdAt"`
	}
	out := []item{}
	for rows.Next() {
		var it item
		if err := rows.Scan(&it.ID, &it.SpaceID, &it.TargetUserID, &it.Reason, &it.Status, &it.CreatedAt); err != nil {
			writeJSON(w, 500, map[string]string{"error": err.Error()})
			return
		}
		out = append(out, it)
	}
	writeJSON(w, 200, map[string]any{"cases": out})
}

func (s *Server) entitlement(w http.ResponseWriter, _ *http.Request) {
	// P1 commerce hook — default FREE tier for anonymous scaffold sessions.
	writeJSON(w, 200, map[string]any{
		"productId":         "FREE",
		"status":            "active",
		"videoMaxHeight":    480,
		"privateSpaceLimit": 1,
	})
}

func (s *Server) marketplace(w http.ResponseWriter, _ *http.Request) {
	rows, err := s.Store.DB.Query(`SELECT space_id, tier, price_usd, available FROM space_id_listings ORDER BY price_usd DESC`)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()
	type listing struct {
		SpaceID   string `json:"spaceId"`
		Tier      string `json:"tier"`
		PriceUSD  int    `json:"priceUsd"`
		Available bool   `json:"available"`
	}
	out := []listing{}
	for rows.Next() {
		var l listing
		var avail int
		if err := rows.Scan(&l.SpaceID, &l.Tier, &l.PriceUSD, &avail); err != nil {
			writeJSON(w, 500, map[string]string{"error": err.Error()})
			return
		}
		l.Available = avail == 1
		out = append(out, l)
	}
	writeJSON(w, 200, map[string]any{"listings": out, "note": "P1 PSP checkout not enabled"})
}

func (s *Server) register(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Handle   string `json:"handle"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, 400, map[string]string{"error": "invalid body"})
		return
	}
	body.Email = strings.ToLower(strings.TrimSpace(body.Email))
	body.Handle = strings.ToLower(strings.TrimSpace(body.Handle))
	if len(body.Password) < 12 || body.Email == "" || len(body.Handle) < 3 {
		writeJSON(w, 400, map[string]string{"error": "validation failed"})
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(body.Password), bcrypt.DefaultCost)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": "hash failed"})
		return
	}
	id := uuid.NewString()
	now := time.Now().UTC().Format(time.RFC3339)
	_, err = s.Store.DB.Exec(
		`INSERT INTO users(id, email, handle, password_hash, age_verified, status, created_at) VALUES(?,?,?,?,0,'ACTIVE',?)`,
		id, body.Email, body.Handle, string(hash), now,
	)
	if err != nil {
		writeJSON(w, 409, map[string]string{"error": "email or handle taken"})
		return
	}
	_, _ = s.Store.DB.Exec(
		`INSERT INTO entitlements(user_id, product_id, video_max_height, private_space_limit, status, updated_at) VALUES(?,?,?,?, 'active', ?)`,
		id, "FREE", 480, 1, now,
	)
	writeJSON(w, 201, map[string]any{"userId": id, "handle": body.Handle, "status": "PENDING_EMAIL"})
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, 400, map[string]string{"error": "invalid body"})
		return
	}
	var id, handle, hash string
	err := s.Store.DB.QueryRow(
		`SELECT id, handle, password_hash FROM users WHERE email=?`,
		strings.ToLower(strings.TrimSpace(body.Email)),
	).Scan(&id, &handle, &hash)
	if err != nil || bcrypt.CompareHashAndPassword([]byte(hash), []byte(body.Password)) != nil {
		writeJSON(w, 401, map[string]string{"error": "invalid credentials"})
		return
	}
	// Opaque session cookie prefix hc_ per ADR-001
	http.SetCookie(w, &http.Cookie{
		Name:     "hc_session",
		Value:    id,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   7 * 24 * 3600,
	})
	writeJSON(w, 200, map[string]any{"userId": id, "handle": handle})
}
