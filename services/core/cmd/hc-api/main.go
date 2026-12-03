package main

import (
	"log"
	"net/http"
	"os"
	"time"

	"github.com/Erchard/DHT-Radio/services/core/internal/floor"
	"github.com/Erchard/DHT-Radio/services/core/internal/httpapi"
	"github.com/Erchard/DHT-Radio/services/core/internal/media"
	"github.com/Erchard/DHT-Radio/services/core/internal/store"
)

func main() {
	st, err := store.Open()
	if err != nil {
		log.Fatal(err)
	}
	defer st.DB.Close()

	fl := floor.New(st)
	med := media.NewFromEnv()
	hub := httpapi.NewHub()
	handler := httpapi.NewServer(st, fl, med, hub)

	go func() {
		t := time.NewTicker(time.Second)
		defer t.Stop()
		for range t.C {
			_ = fl.WatchdogOnce()
		}
	}()

	addr := envOr("HC_API_ADDR", ":8080")
	log.Printf("AXYGATE HC API listening on %s (isolated from Free mesh)", addr)
	log.Fatal(http.ListenAndServe(addr, handler))
}

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
