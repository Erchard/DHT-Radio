package floor

import (
	"database/sql"
	"errors"
	"sync"
	"time"

	"github.com/Erchard/DHT-Radio/services/core/internal/store"
)

var ErrBusy = errors.New("floor busy")

type Grant struct {
	Granted       bool   `json:"granted"`
	Reason        string `json:"reason,omitempty"`
	Epoch         int64  `json:"epoch"`
	LeaseExpires  string `json:"leaseExpiresAt,omitempty"`
	HolderID      string `json:"holderId,omitempty"`
	HolderHandle  string `json:"holderHandle,omitempty"`
	Mode          string `json:"mode,omitempty"`
	CanPublish    bool   `json:"canPublish"`
	LiveKitToken  string `json:"livekitToken,omitempty"`
}

type Coordinator struct {
	store *store.Store
	mu    sync.Mutex
}

func New(s *store.Store) *Coordinator {
	return &Coordinator{store: s}
}

func (c *Coordinator) Snapshot(spaceID string) (Grant, error) {
	var epoch int64
	var holderID, holderHandle, mode, expires sql.NullString
	err := c.store.DB.QueryRow(
		`SELECT epoch, holder_id, holder_handle, mode, expires_at FROM floor_leases WHERE space_id=?`,
		spaceID,
	).Scan(&epoch, &holderID, &holderHandle, &mode, &expires)
	if err != nil {
		return Grant{}, err
	}
	g := Grant{Epoch: epoch, CanPublish: false}
	if holderID.Valid && expires.Valid {
		if t, e := time.Parse(time.RFC3339, expires.String); e == nil && t.After(time.Now().UTC()) {
			g.HolderID = holderID.String
			g.HolderHandle = holderHandle.String
			g.Mode = mode.String
			g.LeaseExpires = expires.String
			g.Granted = true
		}
	}
	return g, nil
}

func (c *Coordinator) Request(spaceID, userID, handle, mode string) (Grant, error) {
	c.mu.Lock()
	defer c.mu.Unlock()

	now := time.Now().UTC()
	cur, err := c.Snapshot(spaceID)
	if err != nil {
		return Grant{}, err
	}
	if cur.Granted && cur.HolderID != "" && cur.HolderID != userID {
		return Grant{Granted: false, Reason: "Floor busy — queued", Epoch: cur.Epoch}, ErrBusy
	}

	epoch := cur.Epoch + 1
	expires := now.Add(60 * time.Second).Format(time.RFC3339)
	_, err = c.store.DB.Exec(
		`UPDATE floor_leases SET epoch=?, holder_id=?, holder_handle=?, mode=?, expires_at=?, updated_at=? WHERE space_id=?`,
		epoch, userID, handle, mode, expires, now.Format(time.RFC3339), spaceID,
	)
	if err != nil {
		return Grant{}, err
	}
	return Grant{
		Granted:      true,
		Epoch:        epoch,
		LeaseExpires: expires,
		HolderID:     userID,
		HolderHandle: handle,
		Mode:         mode,
		CanPublish:   true,
	}, nil
}

func (c *Coordinator) Release(spaceID, userID string) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	cur, err := c.Snapshot(spaceID)
	if err != nil {
		return err
	}
	if cur.HolderID != "" && cur.HolderID != userID {
		return nil // ignore stale release
	}
	now := time.Now().UTC().Format(time.RFC3339)
	_, err = c.store.DB.Exec(
		`UPDATE floor_leases SET holder_id=NULL, holder_handle=NULL, mode=NULL, expires_at=NULL, updated_at=? WHERE space_id=?`,
		now, spaceID,
	)
	return err
}

func (c *Coordinator) WatchdogOnce() error {
	now := time.Now().UTC().Format(time.RFC3339)
	_, err := c.store.DB.Exec(
		`UPDATE floor_leases SET holder_id=NULL, holder_handle=NULL, mode=NULL, expires_at=NULL, updated_at=?
		 WHERE expires_at IS NOT NULL AND expires_at < ?`,
		now, now,
	)
	return err
}
