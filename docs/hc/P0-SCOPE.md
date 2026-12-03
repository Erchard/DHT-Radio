# AXYGATE HC — P0 scope & non-goals

## P0 includes

- Identity: register / login / email verify / session cookies
- Spaces: Open / Private / Premium metadata, catalog, join/leave, favorites
- Floor control: one speaker per Space (DB lease + epoch)
- Media: LiveKit SFU voice + optional single central video
- Trust MVP: age gate, report/block, admin case list
- QUANTUM UI at `/` with link to Free at `/free/`

## P0 non-goals

- Space ID Marketplace checkout (P1 scaffold only)
- PSP payouts, Human Marketplace, skins
- White-label / Connect API / SSO
- AI live translation
- Native iOS/Android stores
- Any coupling to Free Nostr mesh or radio VFO UI

## Isolation reminders

See [ADR-001-free-vs-hc-isolation.md](./ADR-001-free-vs-hc-isolation.md).
