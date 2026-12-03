# AXYCODE DHT — Decentralized 1980s Radio on Rust and WebRTC

A desktop and web transceiver styled after 1980s amateur HF/VHF radios with **live WebRTC voice and zero central signaling server**. Every front-panel control actually works: from the VFO tuning dial and mode filters to squelch and the analog needle S-meter.

- **Live web (Pro / AXYGATE PTG):** [https://axygate.com/](https://axygate.com/)
- **Live web (Free):** [https://axygate.com/free/](https://axygate.com/free/)
- **Live web (HC Quantum):** [https://axygate.com/hc/](https://axygate.com/hc/)
- **User Guide (English):** [`USER_GUIDE_EN.md`](./USER_GUIDE_EN.md)
- **AI / IDE assistant guide:** [`AGENTS.md`](./AGENTS.md)
- **CW Morse beacon station:** [`morse-station/`](./morse-station/)

---

## Features

- **Maximum decentralization (no central signaling DB):**
  - **Native Rust node (`rust-desktop/`):** embedded `libp2p` (Kademlia DHT + mDNS for LAN discovery + GossipSub + QUIC/TCP + Noise encryption).
  - **Serverless discovery via WebRTC / Nostr:** client connections through public decentralized Nostr relays (`trystero`) + operator gossip over `RTCDataChannel`.
  - **Local P2P bridge (`BroadcastChannel`):** instant WebRTC between tabs on the same machine, even offline.
  - **Manual SDP exchange (Offer/Answer):** fallback P2P channel for direct pairing over any text channel.
  - **Self-hosted STUN/TURN (`coturn` on axygate.com):** media relay for mobile CGNAT and strict firewalls (`turns:` TLS on 5349).
- **Real 1980s-style audio DSP (Web Audio API):**
  - Bandpass character per mode: `USB`, `LSB` (300–2650 Hz), `AM` (warm path with light saturation), `FM` (clean discriminator).
  - Atmospheric band noise with slow ionospheric QSB on HF bands.
  - Real **Squelch** that closes the RX path below the signal threshold.
  - Physically modeled needle **S-meter / RF PWR** (RX signal strength and mic modulation on TX).
  - Relay click on `PTT` (or Space), optional `Roger Beep`, and `MONI` sidetone.
- **Practical frequency navigation:**
  - Random band + frequency on first load (spread operators across the spectrum).
  - Inertial `VFO DIAL` (circular drag, mouse wheel, arrow keys, step buttons).
  - Clickable band-activity strip on the VFD: see every operator on the band; click jumps to their frequency.
  - Automatic `SCAN` (stops when it finds an active operator).
  - 4 memory channels (`M1–M4`) persisted in `localStorage`.
- **Always-on CW beacon (`morse-station/`):**
  - Independent systemd service peer (callsign `AXYCW`) that Morse-keys `AXYCODE ARSEN HUZHVA`.
  - Real mesh participant — not hardcoded into the web client; stop/start without rebuilding the UI.

---

## Architecture and project layout

npm workspaces monorepo: Free anonymous mesh + AXYGATE HC. Free radio packages never import HC; HC never uses RadioApp/Nostr.

```text
.
├── package.json                # Workspaces root (dev/build/lint orchestrator)
├── apps/hc/                    # Site root (/) — AXYGATE HC QUANTUM → dist/
├── apps/free/                  # /free/ — NullPolicy anonymous mesh → dist/free/
├── packages/radio-*            # Free only (DSP, mesh, RadioApp)
├── packages/hc-*               # HC only (contracts, QUANTUM UI)
├── services/core/              # HC Go API (floor, identity, reports, media tokens)
├── docs/hc/                    # Isolation ADR + P0 scope
├── morse-station/              # Free-mesh CW beacon
└── rust-desktop/               # Native desktop (Free stack)
```

```bash
npm run dev              # HC on :3000
npm run dev:free         # Free on :3001
npm run build            # HC → dist/ + Free → dist/free/
npm run test:hc-api      # Go floor/API tests
```

> `server/` on the VPS (ops notes / secrets) is gitignored and not part of the public tree.

---

## Live deployment (axygate.com)

Production stack on the VPS:

| Component | Role |
|---|---|
| Nginx + Let's Encrypt | Serves `dist/` — commercial RadioApp at `/`, Free at `/free/`, HC at `/hc/` |
| `coturn` | STUN `3478`, TURN UDP/TCP `3478`, TURNS TLS `5349` |
| `axycode-morse-station` | systemd CW beacon peer on **20m** (random frequency each restart) |

Web UI deploy (on the VPS, after `git pull`):

```bash
cd ~/apps/DHT-Radio
git pull
npm install --legacy-peer-deps
npm run build   # Pro → dist/ + Free → dist/free/
sudo rsync -a --delete dist/ /var/www/axycode-radio/
sudo systemctl reload nginx
```

Nginx must SPA-fallback both `/` → `/index.html` and `/free/` → `/free/index.html` (see `server/deploy-web.sh`).

Morse station control:

```bash
sudo systemctl start axycode-morse-station
sudo systemctl stop axycode-morse-station
sudo systemctl status axycode-morse-station
sudo journalctl -u axycode-morse-station -f
```

TURN/STUN service:

```bash
sudo systemctl status coturn
```

### Mesh compatibility note

Free mesh Trystero `appId` is **`kv84-dht-radio-v1`** (shared with legacy AI Studio). Pro uses a separate `axycode-commercial-radio-v1` room — the products do not see each other on the air.

---

## Quick start (web, development)

### Requirements
- **Node.js** `>= 20` (recommended `22 LTS`) and `npm`

### Run locally

```bash
git clone https://github.com/Erchard/DHT-Radio.git
cd DHT-Radio
npm install --legacy-peer-deps
npm run dev
```

The app opens at `http://localhost:3000`. To test voice without a second PC, open two browser tabs: they connect automatically via `BroadcastChannel` + `WebRTC`.

### Typecheck and production frontend build

```bash
npm run lint
npm run build
```

> **Note:** The frontend builds into `dist/`, which Tauri picks up for desktop builds (`frontendDist: "../dist"`). Microphone / WebRTC in production require **HTTPS** (or `localhost`).

---

## Building the native desktop app (Rust + Tauri v2)

Before building for **any** desktop OS, make sure you have:
1. **Rust** (via [rustup.rs](https://rustup.rs)):
   ```bash
   rustc --version   # recommended >= 1.80
   cargo --version
   ```
2. **Tauri CLI v2**:
   ```bash
   cargo install tauri-cli --version "^2"
   ```
3. **Frontend build** (from the repo root before compiling Rust):
   ```bash
   npm install --legacy-peer-deps
   npm run build
   ```

---

### 1. Windows (Windows 10 / 11, x64 or ARM64)

#### System dependencies:
1. Install **Microsoft C++ Build Tools** (Visual Studio Installer → workload *Desktop development with C++*).
2. Install **WebView2 Runtime** (bundled on Windows 11; on Windows 10 download from [Microsoft](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)).
3. Install **Rust** (`x86_64-pc-windows-msvc`) and **Node.js**.

#### Build commands (PowerShell or Terminal):
```powershell
npm install --legacy-peer-deps
npm run build
cd rust-desktop
cargo tauri build
```

#### Where to find the app:
- **NSIS installer (`.exe`)**: `rust-desktop\target\release\bundle\nsis\`
- **MSI installer (`.msi`)**: `rust-desktop\target\release\bundle\msi\`
- Portable binary: `rust-desktop\target\release\`

---

### 2. macOS (Apple Silicon M1–M4 and Intel)

#### System dependencies:
1. Install Xcode Command Line Tools:
   ```bash
   xcode-select --install
   ```
2. Install Rust and Node.js (e.g. Homebrew or official installers).

#### Build for the current architecture (Apple Silicon or Intel):
```bash
npm install --legacy-peer-deps
npm run build
cd rust-desktop
cargo tauri build
```

#### Universal Binary (Intel + Apple Silicon):
```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm install --legacy-peer-deps
npm run build
cd rust-desktop
cargo tauri build --target universal-apple-darwin
```

#### Where to find the app:
- **`.dmg` disk image**: `rust-desktop/target/release/bundle/dmg/`
- **`.app` package**: `rust-desktop/target/release/bundle/macos/`

> **Note on macOS Gatekeeper and the microphone:** if the build is not signed with an Apple Developer certificate, first launch on another Mac may require right-click → *Open*, or `xattr -cr` on the `.app`.

---

### 3. Linux (Ubuntu / Debian, Fedora, Arch)

#### System dependencies:

**Ubuntu / Debian:**
```bash
sudo apt update
sudo apt install -y \
  build-essential curl wget file libxdo-dev libssl-dev \
  libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev \
  pkg-config
```

**Fedora:**
```bash
sudo dnf install -y \
  webkit2gtk4.1-devel openssl-devel curl wget file \
  libappindicator-gtk3-devel librsvg2-devel @development-tools
```

**Arch Linux:**
```bash
sudo pacman -S --needed \
  webkit2gtk-4.1 base-devel curl wget file openssl \
  appmenu-gtk-module libappindicator-gtk3 librsvg
```

#### Build commands:
```bash
npm install --legacy-peer-deps
npm run build
cd rust-desktop
cargo tauri build
```

#### Where to find the app:
- **Debian/Ubuntu (`.deb`)**: `rust-desktop/target/release/bundle/deb/`
- **AppImage (`.AppImage`)**: `rust-desktop/target/release/bundle/appimage/`
- **RPM (`.rpm`)**: `rust-desktop/target/release/bundle/rpm/`

---

### Desktop hot-dev mode

To run the Tauri window alongside the local Vite server without a full `dist/` rebuild:
1. Start the web server in the first terminal:
   ```bash
   npm run dev
   ```
2. Temporarily set `"devUrl": "http://localhost:3000"` in `rust-desktop/tauri.conf.json` (`build` section) and run in a second terminal:
   ```bash
   cd rust-desktop
   cargo tauri dev
   ```

---

## Operator quick start

1. Open [https://axygate.com/](https://axygate.com/) for Pro, or [https://axygate.com/free/](https://axygate.com/free/) for the anonymous Free mesh (use the **Pro | Free** tabs).
2. Click **POWER ON** to power the transceiver, start the audio chain, and join the decentralized mesh.
3. Confirm / edit your **CALLSIGN** (random default on first visit; saved in `localStorage`).
4. You start on a **random band/frequency** — use **SCAN**, the spectrum strip, or **P2P Network → Tune** to find others (including CW beacon `AXYCW` on **20m**).
5. Adjust **AF GAIN** and **SQUELCH**.
6. Hold **HOLD TO TALK (SPACE)** or the **Spacebar** to transmit.

---

## FAQ and troubleshooting

- **Internet peers never appear on the strip:** make sure the station is on (**POWER ON**) and the firewall is not blocking outbound `wss://` WebSockets to public Nostr relays. Check **P2P Network → Nostr Relays** (needs `> 0`). For relay-less operation use **P2P Network → Direct relay-less P2P (Manual SDP)**.
- **I see a peer but hear no voice (especially on mobile / office Wi‑Fi):** media may need TURN. Production clients already include `axygate.com` STUN/TURN/TURNS ICE servers. Hard-refresh the page. Manual SDP still helps when Nostr is blocked.
- **Different site URLs don't see each other:** peers must share the same Trystero `appId` + room. AI Studio and axygate currently share `kv84-dht-radio-v1`.
- **A peer on another frequency cannot hear you:** WebRTC voice is mixed only for operators tuned within **±2.5 kHz** of your frequency.
- **Cannot find the Morse beacon:** open **20m**, use **SCAN** or **P2P Network** and look for callsign **`AXYCW`** (frequency is randomized inside 20m on each station restart).
- **Microphone does not work in the browser / WebView:** check OS mic permissions and ensure the web build runs on `HTTPS` or `localhost`.
