package store

import (
	"database/sql"
	"fmt"
	"os"
	"sync"
	"time"

	_ "modernc.org/sqlite"
)

type Store struct {
	DB *sql.DB
	mu sync.Mutex
}

func Open() (*Store, error) {
	dsn := os.Getenv("HC_DATABASE_URL")
	if dsn == "" {
		dsn = "file:hc.db?cache=shared&mode=rwc"
	}
	// Postgres DSN starts with postgres:// — for P0 CI/local we use SQLite.
	if len(dsn) > 10 && (dsn[:8] == "postgres" || dsn[:11] == "postgresql") {
		return nil, fmt.Errorf("postgres driver not bundled in this scaffold; use SQLite DSN or empty HC_DATABASE_URL")
	}
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	s := &Store{DB: db}
	if err := s.migrate(); err != nil {
		_ = db.Close()
		return nil, err
	}
	return s, nil
}

func (s *Store) migrate() error {
	_, err := s.DB.Exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  handle TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  age_verified INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS spaces (
  id TEXT PRIMARY KEY,
  space_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  owner_id TEXT,
  capacity INTEGER NOT NULL DEFAULT 100,
  member_count INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS floor_leases (
  space_id TEXT PRIMARY KEY,
  epoch INTEGER NOT NULL,
  holder_id TEXT,
  holder_handle TEXT,
  mode TEXT,
  expires_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  space_id TEXT NOT NULL,
  target_user_id TEXT NOT NULL,
  reporter_id TEXT,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS entitlements (
  user_id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL DEFAULT 'FREE',
  video_max_height INTEGER NOT NULL DEFAULT 480,
  private_space_limit INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS space_id_listings (
  space_id TEXT PRIMARY KEY,
  tier TEXT NOT NULL,
  price_usd INTEGER NOT NULL,
  available INTEGER NOT NULL DEFAULT 1
);
`)
	if err != nil {
		return err
	}
	return s.seed()
}

func (s *Store) seed() error {
	var n int
	if err := s.DB.QueryRow(`SELECT COUNT(*) FROM spaces`).Scan(&n); err != nil {
		return err
	}
	if n > 0 {
		return nil
	}
	now := time.Now().UTC().Format(time.RFC3339)
	seeds := []struct {
		id, spaceID, name, typ string
		count                  int
	}{
		{"sp-0144", "0144", "Global Commons", "Open", 24},
		{"sp-0888", "0888", "Private Circle", "Private", 8},
		{"sp-7777", "7777", "Quantum Sessions", "Premium", 16},
		{"sp-2048", "2048", "Future Society", "Open", 12},
		{"sp-2026", "2026", "Creative Minds", "Open", 6},
	}
	for _, row := range seeds {
		if _, err := s.DB.Exec(
			`INSERT INTO spaces(id, space_id, name, type, member_count, created_at) VALUES(?,?,?,?,?,?)`,
			row.id, row.spaceID, row.name, row.typ, row.count, now,
		); err != nil {
			return err
		}
		if _, err := s.DB.Exec(
			`INSERT INTO floor_leases(space_id, epoch, updated_at) VALUES(?,?,?)`,
			row.spaceID, 1, now,
		); err != nil {
			return err
		}
	}
	listings := []struct {
		id, tier string
		price    int
	}{
		{"0001", "Legendary", 9999},
		{"0088", "Exclusive", 1499},
		{"9999", "Premium", 99},
	}
	for _, l := range listings {
		if _, err := s.DB.Exec(
			`INSERT INTO space_id_listings(space_id, tier, price_usd, available) VALUES(?,?,?,1)`,
			l.id, l.tier, l.price,
		); err != nil {
			return err
		}
	}
	return nil
}
