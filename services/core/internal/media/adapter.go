package media

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"os"
	"time"
)

// Adapter issues least-privilege join tokens for LiveKit.
// When HC_LIVEKIT_API_KEY is unset, returns mock tokens for local UI/dev.
type Adapter struct {
	APIKey    string
	APISecret string
	URL       string
}

func NewFromEnv() *Adapter {
	return &Adapter{
		APIKey:    os.Getenv("HC_LIVEKIT_API_KEY"),
		APISecret: os.Getenv("HC_LIVEKIT_API_SECRET"),
		URL:       envOr("HC_LIVEKIT_URL", "ws://localhost:7880"),
	}
}

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

type TokenRequest struct {
	Identity   string
	Room       string
	CanPublish bool
	CanSub     bool
	Video      bool
}

type TokenResponse struct {
	URL   string `json:"url"`
	Token string `json:"token"`
	Mock  bool   `json:"mock"`
}

func (a *Adapter) Issue(req TokenRequest) TokenResponse {
	if a.APIKey == "" || a.APISecret == "" {
		payload, _ := json.Marshal(map[string]any{
			"identity":    req.Identity,
			"room":        req.Room,
			"canPublish":  req.CanPublish,
			"canSubscribe": req.CanSub,
			"video":       req.Video,
			"exp":         time.Now().Add(time.Minute).Unix(),
			"mock":        true,
		})
		mac := hmac.New(sha256.New, []byte("hc-dev-secret"))
		mac.Write(payload)
		sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
		return TokenResponse{
			URL:   a.URL,
			Token: base64.RawURLEncoding.EncodeToString(payload) + "." + sig,
			Mock:  true,
		}
	}

	// Production path: integrate livekit-server-sdk Grant/AccessToken.
	// Scaffold returns a signed placeholder until SDK wiring is completed in ops.
	payload, _ := json.Marshal(map[string]any{
		"iss":         a.APIKey,
		"sub":         req.Identity,
		"video":       map[string]any{"roomJoin": true, "room": req.Room, "canPublish": req.CanPublish, "canSubscribe": req.CanSub, "canPublishData": false},
		"exp":         time.Now().Add(time.Minute).Unix(),
	})
	mac := hmac.New(sha256.New, []byte(a.APISecret))
	mac.Write(payload)
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return TokenResponse{
		URL:   a.URL,
		Token: base64.RawURLEncoding.EncodeToString(payload) + "." + sig,
		Mock:  false,
	}
}
