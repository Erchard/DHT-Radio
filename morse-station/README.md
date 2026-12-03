# AXYCODE Morse Station

Isolated **always-on CW beacon** peer for the AXYCODE DHT radio mesh.

This is a real mesh participant (Nostr + WebRTC via headless Chromium), not a fake
client-side simulation. Stop/start it independently of the web UI — no client rebuild.

## What it does

- Joins the same room as browsers (`appId` + `ether-global-mesh`)
- Broadcasts as callsign **`AXYCW`** on **`20m / 14200 kHz / USB`**
- Continuously streams Morse audio: **`AXYCODE ARSEN HUZHVA`**
- Visible on the band spectrum for every online operator

## Server control (axygate)

```bash
sudo systemctl start axycode-morse-station
sudo systemctl stop axycode-morse-station
sudo systemctl status axycode-morse-station
sudo journalctl -u axycode-morse-station -f
```

Config: `morse-station/.env` then `sudo systemctl restart axycode-morse-station`.

## Tune in

1. https://axygate.com → POWER ON
2. Band 20m, near 14.200 MHz (±2.5 kHz)
3. See AXYCW on spectrum; hear CW on frequency
