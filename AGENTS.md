# AGENTS.md — Developer & AI Coding Assistant Context

This document provides complete architectural context, invariants, and extension guidelines for AI coding assistants (Cursor, Claude Code, Windsurf, Copilot, Zed, Gemini CLI, etc.) continuing development on **AXYCODE DHT**.

---

## 1. Project Identity & Core Philosophy

**AXYCODE DHT** is a decentralized 1980s-style amateur radio voice transceiver with zero central signaling database.
- **Live site:** `https://axygate.com`
- **UI Language:** English (`en`), using authentic amateur radio terminology (`CALLSIGN`, `BAND`, `MODE`, `SQUELCH`, `TRANSMIT` / `PTT`).
- **Design & UX Invariant ("Nothing extra — only what actually works"):**
  - Do **NOT** add decorative switches, dummy meters, fake status tickers, chatbots, or video streams.
  - Every knob, button, meter, and display segment MUST map directly to real audio DSP, WebRTC media routing, or decentralized peer discovery.
- **No Fake Peers / No Simulations:**
  - Never invent simulated bots or fake `setTimeout` radio transmissions inside the client.
  - Only real connected peers from `DecentralizedRadioMesh` (Nostr, BroadcastChannel, Manual SDP, Rust libp2p DHT, or the independent `morse-station/` process) may appear on the band spectrum or operator list.
- **No Central Signaling Server:**
  - Do not introduce a centralized signaling database, proprietary matchmaking API, or auth backend.
  - Keep discovery decentralized (Nostr + BroadcastChannel + Manual SDP + optional Rust libp2p).
  - **Allowed infrastructure:** HTTPS static hosting, and **STUN/TURN** (`coturn`) for WebRTC NAT traversal. TURN relays media only; it is not an app control plane.

---

## 2. Tech Stack & Directory Layout

### Frontend (`/` & `/src`)
- **Framework:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`).
- **Fonts:** `Chakra Petch` (hardware silkscreen labels), `IBM Plex Sans` (UI copy), `JetBrains Mono` (tabular VFD numerals & telemetry) loaded in `index.html` and configured in `src/index.css`.
- **Key Modules:**
  - `src/lib/radioTypes.ts`: Band limits (`40m`, `20m`, `11m`, `2m`), modes (`USB`, `LSB`, `AM`, `FM`), step sizes, `RemoteOperator`, `NetworkStats`, `MemoryChannel`, `generateDefaultCallsign()`, `generateRandomTune()`.
  - `src/lib/radioAudioEngine.ts`: `RadioAudioEngine` class — pure Web Audio API DSP graph:
    - RX path: atmospheric pink/white static + QSB LFO + remote `MediaStreamAudioSourceNode`s → `detuneFilter` → `rxBus` → `rxBandpass` → `rxHighcut` → `rxSaturation` (`WaveShaperNode`) → `squelchGate` → `masterGain`.
    - TX path: `getUserMedia` → highpass (280 Hz) → lowpass (3000 Hz) → `DynamicsCompressorNode` → `micGateGain` (gated by PTT) → `txDestination` (`MediaStreamAudioDestinationNode` sent over WebRTC) + optional `micMonitorGain` (`MONI`).
    - Synthesized hardware audio: `playTuningTick()`, `playRelayClick(txOn)`, `playRogerBeep()`.
    - `tickMeterAndSquelch(activeOperatorsOnFreq, anyRemoteTx)` computes live RMS for `AnalogSMeter` and controls `squelchGate`.
  - `src/lib/p2pRadio.ts`: `DecentralizedRadioMesh` class — multi-transport serverless WebRTC mesh:
    1. **Nostr (`trystero` v0.27):** `joinRoom({ appId: 'kv84-dht-radio-v1', relayConfig: { urls: RELAY_URLS, redundancy: 3 }, rtcConfig: { iceServers } }, 'ether-global-mesh')`.
       - **Current `appId`:** `kv84-dht-radio-v1` (kept for compatibility with legacy AI Studio deployments). Changing it splits the mesh.
       - Uses `room.makeAction('beacon')`, `room.makeAction('gossip')`, `room.addStream(...)`, `room.onPeerStream(...)`.
       - **Important `trystero` v0.27 API rule:** `action.send(data, { target: peerId })` expects a `SendOptions` object as its second parameter, NOT a bare string!
       - **ICE:** includes self-hosted `axygate.com` STUN/TURN/TURNS plus public STUN fallbacks.
    2. **Local tabs (`BroadcastChannel('axycode-dht-local-v1')`):** Deterministic initiator (`this.operatorId > msg.from`) prevents WebRTC offer glare.
    3. **Manual SDP Exchange:** `createManualOffer()`, `acceptManualOfferAndCreateAnswer()`, `acceptManualAnswer()` for zero-relay / airgapped connections.
    4. **Tauri Native Bridge (`window.__TAURI__`):** Invokes `dht_broadcast_beacon` and listens for `dht:beacon` events emitted by Rust.
    - Deduplicates peers by `operatorId`, preferring `local-webrtc` over `nostr-webrtc`.
  - `src/lib/rustProjectArchive.ts`: Uses Vite `?raw` imports of `/rust-desktop/**` + `jszip` to bundle a live downloadable ZIP in the browser. If you add/rename files in `rust-desktop/`, update `rustProjectArchive.ts` accordingly.
  - `src/components/AnalogSMeter.tsx`: Spring-damped SVG needle gauge driven at 60fps via `levelRef` (`requestAnimationFrame`).
  - `src/components/RotaryControls.tsx`: `VfoDial` (circular pointer-capture drag, wheel, keyboard arrows) and `PotKnob` (vertical drag + wheel).
  - `src/components/VfdDisplay.tsx`: Recessed phosphor readout, clickable band spectrum (`operatorsInBand`), and current frequency operator roster (`operatorsOnFreq`).
  - `src/components/UtilityModals.tsx`: `NetworkModal` and `RustDesktopModal`.
  - `src/App.tsx`: Top-level radio state, Spacebar PTT handling (guards against `INPUT`/`TEXTAREA` focus), frequency passband matching (`Math.abs(op.freqKhz - currentFreq) <= 2.5`), `SCAN` interval, random initial VFO via `generateRandomTune()`.

### Morse beacon station (`/morse-station`)
- Isolated Node package + Playwright Chromium headless peer.
- systemd unit: `axycode-morse-station`.
- Callsign `AXYCW`, message `AXYCODE ARSEN HUZHVA`, band fixed to **20m**, frequency randomized on each service start.
- Must use the same Trystero `appId` / room / ICE servers as the web client.
- Stop/start independently of the web UI (`systemctl stop|start axycode-morse-station`).

### Rust Desktop Backend (`/rust-desktop`)
- **Runtime:** Tauri v2 (`tauri = "2"`, `withGlobalTauri: true` in `rust-desktop/tauri.conf.json`) + `tokio`.
- **Networking:** `libp2p = "0.54"` with `kad` (Kademlia DHT), `mdns`, `gossipsub`, `identify`, `noise`, `yamux`, `tcp`, `quic`, `dns`.
- `rust-desktop/src/dht_node.rs`: Runs the `Swarm` event loop, subscribes to GossipSub topics, stores frequency records in Kademlia, auto-dials mDNS-discovered LAN peers, and emits `dht:beacon` / `dht:signal` / `dht:ready` events to the Tauri WebView.
- `rust-desktop/src/main.rs`: Exposes Tauri commands `dht_broadcast_beacon`, `dht_send_webrtc_signal`, `dht_dial_multiaddr`.

### Production infra (axygate.com, not fully in git)
- Nginx serves `/var/www/axycode-radio` (Vite `dist/`) with HTTPS.
- `coturn` provides STUN/TURN/TURNS for NAT traversal.
- Ops notes may live under gitignored `server/`.

---

## 3. Coding Conventions & Verification

1. **Always verify TypeScript and Vite builds after edits:**
   ```bash
   npm run lint   # runs tsc --noEmit
   npm run build  # runs vite build -> dist/
   ```
2. **Verify Rust changes locally when Rust toolchain is available:**
   ```bash
   cd rust-desktop && cargo check
   ```
3. **Tailwind CSS v4:** Configured via `@import "tailwindcss";` and `@theme` in `src/index.css`. Avoid inline style sprawl except dynamic transforms (`rotate(${deg}deg)` / `left: ${pos}%`).
4. **Audio Browser Policy:** `AudioContext` must only be instantiated/resumed inside user gesture handlers (`handleTogglePower`), and `getUserMedia` is requested lazily on first `PTT` press (`ensureMicrophone`) so passive listeners can tune and scan without mic prompts.
5. **WebRTC Remote Audio in Chromium/WebView2/WebKit:** Keep the detached `<audio>` element (`audioEl.muted = true; audioEl.play()`) in `RadioAudioEngine.addOrUpdateRemoteStream` — without an attached playing media element, Chromium does not pump frames into `MediaStreamAudioSourceNode`.
6. **Deploy + docs:** After production-facing changes, update docs if behavior changed, deploy `dist/` to axygate when applicable, and push commits to `origin`.

---

## 4. Planned / High-Value Next Engineering Steps

If asked to extend the project further, prioritize these concrete improvements:
1. **End-to-End WebRTC Signaling over Rust `libp2p` GossipSub:**
   - Currently `dht_node.rs` supports `DhtCommand::SendSignal` and emits `dht:signal`, and `p2pRadio.ts` bridges `dht:beacon`. Next step: wire `RTCPeerConnection` offer/answer/ICE in `p2pRadio.ts` directly over `dht_send_webrtc_signal` / `dht:signal` so two desktop instances on WAN Kademlia DHT establish voice without needing Nostr relays at all.
2. **Public/Custom Kademlia Bootstrap Multiaddr Settings:**
   - Pass user-configured bootstrap multiaddrs from UI into `run_dht_node(..., bootstrap_peers)` and expose `dht_dial_multiaddr` in `NetworkModal` when running inside Tauri.
3. **Desktop Build CI (GitHub Actions):**
   - Add `.github/workflows/release.yml` using `tauri-apps/tauri-action` to produce signed/unsigned artifacts for Windows (`.exe`/`.msi`), macOS (`universal-apple-darwin.dmg`), and Linux (`.AppImage`/`.deb`).
4. **Time-limited TURN credentials:**
   - Replace static TURN username/password in the client with short-lived REST credentials minted by a tiny endpoint (still no signaling DB).
5. **Pure-Rust Audio & WebRTC Option (Optional Migration):**
   - If removing WebView completely in the future, replace Web Audio + Browser WebRTC with `cpal` + `audiopus` + `webrtc` crate + `eframe`/`egui` while reusing `rust-desktop/src/dht_node.rs` unchanged.
