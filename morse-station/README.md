# AXYCODE Morse Station

Isolated **always-on CW beacon** peer for the AXYCODE DHT radio mesh.

This is a real mesh participant (Nostr + WebRTC via headless Chromium / Playwright), not a fake
client-side simulation. Stop/start it independently of the web UI — no client rebuild.

## What it does

- Joins the same room as browsers (`appId: kv84-dht-radio-v1` + `ether-global-mesh`)
- Broadcasts as callsign **`AXYCW`** on band **`20m` / `USB`**
- Picks a **random frequency inside 20m** on every service start (then stays there until restart)
- Continuously streams Morse audio: **`AXYCODE ARSEN HUZHVA`**
- Uses the same ICE servers as the web client (including `axygate.com` STUN/TURN/TURNS)
- Visible on the band spectrum for every online operator

## Server control (axygate)

```bash
sudo systemctl start axycode-morse-station
sudo systemctl stop axycode-morse-station
sudo systemctl status axycode-morse-station
sudo journalctl -u axycode-morse-station -f
```

Config: `morse-station/.env` (via systemd `EnvironmentFile`) then
`sudo systemctl restart axycode-morse-station`.

## Local run

```bash
cd morse-station
npm install
npx playwright install chromium
npm start
```

## Tune in

1. Open https://axygate.com/free/ → **POWER ON** (CW beacon is on the free mesh)
2. Switch to band **20m**
3. Open **P2P Network** or use **SCAN** and look for callsign **`AXYCW`**
4. Click **Tune** / the spectrum blip — you must be within **±2.5 kHz** to hear CW
