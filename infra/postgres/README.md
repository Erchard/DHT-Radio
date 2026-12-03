# PostgreSQL for AXYGATE HC

P0 scaffold ships with SQLite (`HC_DATABASE_URL` file DSN) for local/CI.

Production target per TZ: PostgreSQL 16+/18 managed HA.

When switching to Postgres:

1. Set `HC_DATABASE_URL=postgres://...`
2. Add `lib/pq` or `pgx` driver (not bundled in the SQLite scaffold)
3. Keep floor leases in strongly consistent rows (not Redis locks)
