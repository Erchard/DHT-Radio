# AXYGATE HC API (`services/core`)

Modular monolith for HC control plane. **Not used by Free mesh.**

```bash
cd services/core
go test ./...
go run ./cmd/hc-api
```

Env:

- `HC_API_ADDR` (default `:8080`)
- `HC_DATABASE_URL` (SQLite file DSN by default)
- `HC_LIVEKIT_URL` / `HC_LIVEKIT_API_KEY` / `HC_LIVEKIT_API_SECRET`

Frontend: set `NEXT_PUBLIC_HC_API_BASE=http://localhost:8080` when developing against this API.
