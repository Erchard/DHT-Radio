package httpapi

import (
	"encoding/json"
	"net/http"
	"sync"

	"golang.org/x/net/websocket"
)

// Hub is a minimal WSS fan-out for floor/presence events (P0 scaffold).
type Hub struct {
	mu   sync.RWMutex
	subs map[string]map[*websocket.Conn]struct{}
}

func NewHub() *Hub {
	return &Hub{subs: map[string]map[*websocket.Conn]struct{}{}}
}

func (h *Hub) ServeWS(w http.ResponseWriter, r *http.Request) {
	spaceID := r.URL.Query().Get("spaceId")
	if spaceID == "" {
		http.Error(w, "spaceId required", http.StatusBadRequest)
		return
	}
	websocket.Handler(func(ws *websocket.Conn) {
		defer ws.Close()
		h.add(spaceID, ws)
		defer h.remove(spaceID, ws)
		_ = websocket.JSON.Send(ws, map[string]any{
			"type": "space.snapshot",
			"payload": map[string]string{"spaceId": spaceID},
		})
		for {
			var msg map[string]any
			if err := websocket.JSON.Receive(ws, &msg); err != nil {
				return
			}
			// Clients may ping; ignore payloads in scaffold.
		}
	}).ServeHTTP(w, r)
}

func (h *Hub) add(spaceID string, ws *websocket.Conn) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.subs[spaceID] == nil {
		h.subs[spaceID] = map[*websocket.Conn]struct{}{}
	}
	h.subs[spaceID][ws] = struct{}{}
}

func (h *Hub) remove(spaceID string, ws *websocket.Conn) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if m := h.subs[spaceID]; m != nil {
		delete(m, ws)
	}
}

func (h *Hub) Broadcast(spaceID string, event any) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	b, _ := json.Marshal(event)
	for ws := range h.subs[spaceID] {
		_, _ = ws.Write(b)
	}
}
