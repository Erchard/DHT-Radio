# AGENTS.md — Developer & AI Coding Assistant Context

This document provides complete architectural context, invariants, and extension guidelines for AI coding assistants (Cursor, Claude Code, Windsurf, Copilot, Zed, Gemini CLI, etc.) continuing development on **AXYCODE DHT**.

---

## 1. Project Identity & Core Philosophy

**AXYCODE DHT** is a decentralized 1980s-style amateur radio voice transceiver with zero central signaling database.
- **Live site:** `https://axygate.com/` (commercial RadioApp / AXYGATE PTG), `https://axygate.com/free/` (Free mesh), `https://axygate.com/hc/` (HC Quantum)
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

### Monorepo (npm workspaces)
- **Invariant:** free product is canonical; commercial is a policy overlay. Core never imports `apps/*`. Commercial changes must not constrain free.
- **Packages:**
  - `packages/radio-types` — bands, modes, `RemoteOperator`, `generateRandomTune()`, etc.
  - `packages/policy-ports` — `IdentityPort` / `MediaGatePort` / `DiscoveryPort` / `ReportPort` + `createNullPolicy()`.
  - `packages/radio-core` — DSP, mesh transport, UI kit, `RadioApp` (accepts `ProductRuntime`).
- **Apps:**
  - `apps/commercial` → https://axygate.com/ (AXYGATE PTG RadioApp + moderated mesh). Build output: `dist/`.
  - `apps/free` → https://axygate.com/free/ (`FREE_MESH_CONFIG`, NullPolicy). Build output: `dist/free/` with Vite `base: '/free/'`.
  - `apps/hc` → https://axygate.com/hc/ (AXYGATE HC QUANTUM UI + Go/LiveKit). Build output: `dist/hc/`.
  - `packages/hc-ui`, `packages/hc-contracts`, `services/core` — HC only; never imported by Free or commercial RadioApp.
- **Scripts:** `npm run dev` (HC), `dev:free`, `build` / `build:site` (HC then Free into one `dist/`), `lint` (includes `scripts/check-boundaries.mjs`), `test:hc-api`.
- **Isolation ADR:** [`docs/hc/ADR-001-free-vs-hc-isolation.md`](docs/hc/ADR-001-free-vs-hc-isolation.md).

### Frontend (`packages/radio-core` + `apps/*`)
- **Framework:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`).
- **Fonts:** `Chakra Petch` (hardware silkscreen labels), `IBM Plex Sans` (UI copy), `JetBrains Mono` (tabular VFD numerals & telemetry) loaded in each app `index.html` and configured in `packages/radio-core/src/styles/index.css`.
- **Key Modules:**
  - `packages/radio-types`: Band limits (`40m`, `20m`, `11m`, `2m`), modes (`USB`, `LSB`, `AM`, `FM`), step sizes, `RemoteOperator`, `NetworkStats`, `MemoryChannel`, `generateDefaultCallsign()`, `generateRandomTune()`.
  - `packages/radio-core/src/radioAudioEngine.ts`: `RadioAudioEngine` class — pure Web Audio API DSP graph:
    - RX path: atmospheric pink/white static + QSB LFO + remote `MediaStreamAudioSourceNode`s → `detuneFilter` → `rxBus` → `rxBandpass` → `rxHighcut` → `rxSaturation` (`WaveShaperNode`) → `squelchGate` → `masterGain`.
    - TX path: `getUserMedia` → highpass (280 Hz) → lowpass (3000 Hz) → `DynamicsCompressorNode` → `micGateGain` (gated by PTT) → `txDestination` (`MediaStreamAudioDestinationNode` sent over WebRTC) + optional `micMonitorGain` (`MONI`).
    - Synthesized hardware audio: `playTuningTick()`, `playRelayClick(txOn)`, `playRogerBeep()`.
    - `tickMeterAndSquelch(activeOperatorsOnFreq, anyRemoteTx)` computes live RMS for `AnalogSMeter` and controls `squelchGate`.
  - `packages/radio-core/src/p2pRadio.ts`: `DecentralizedRadioMesh` — mesh config injected via `MeshConfig` (`appId`, `roomId`, `broadcastChannelName`, ICE, relays).
    1. **Nostr (`trystero` v0.27):** free uses `appId: 'kv84-dht-radio-v1'` + `ether-global-mesh`; commercial uses `axycode-commercial-radio-v1` + `commercial-moderated-mesh` (isolated).
       - Uses `room.makeAction('beacon')`, `room.makeAction('gossip')`, `room.addStream(...)`, `room.onPeerStream(...)`.
       - **Important `trystero` v0.27 API rule:** `action.send(data, { target: peerId })` expects a `SendOptions` object as its second parameter, NOT a bare string!
       - **ICE:** includes self-hosted `axygate.com` STUN/TURN/TURNS plus public STUN fallbacks (shared media infra only).
    2. **Local tabs (`BroadcastChannel`):** name comes from `MeshConfig.broadcastChannelName`. Deterministic initiator prevents WebRTC offer glare.
    3. **Manual SDP Exchange:** `createManualOffer()`, `acceptManualOfferAndCreateAnswer()`, `acceptManualAnswer()`.
    4. **Tauri Native Bridge (`window.__TAURI__`):** Invokes `dht_broadcast_beacon` and listens for `dht:beacon`.
  - `packages/radio-core/src/RadioApp.tsx`: Shared faceplate; apps inject `ProductRuntime` (policy + mesh + branding).
  - `packages/radio-core/src/rustProjectArchive.ts`: Vite `?raw` imports of `/rust-desktop/**` + `jszip`.
  - Components: `AnalogSMeter`, `RotaryControls`, `VfdDisplay`, `UtilityModals`.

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
   npm run lint        # boundaries + tsc across workspaces
   npm run build       # free app -> dist/
   npm run build:all   # free + commercial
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
