package floor

import (
	"path/filepath"
	"testing"

	"github.com/Erchard/DHT-Radio/services/core/internal/store"
)

func TestOneSpeakerFloor(t *testing.T) {
	t.Setenv("HC_DATABASE_URL", "file:"+filepath.Join(t.TempDir(), "test.db")+"?cache=shared&mode=rwc")
	st, err := store.Open()
	if err != nil {
		t.Fatal(err)
	}
	defer st.DB.Close()

	c := New(st)
	g1, err := c.Request("0144", "u1", "alice", "voice")
	if err != nil || !g1.Granted {
		t.Fatalf("u1 should get floor: %+v %v", g1, err)
	}
	g2, err := c.Request("0144", "u2", "bob", "voice")
	if err != ErrBusy || g2.Granted {
		t.Fatalf("u2 must be denied while u1 holds: %+v %v", g2, err)
	}
	if err := c.Release("0144", "u1"); err != nil {
		t.Fatal(err)
	}
	g3, err := c.Request("0144", "u2", "bob", "voice")
	if err != nil || !g3.Granted {
		t.Fatalf("u2 should get floor after release: %+v %v", g3, err)
	}
}
