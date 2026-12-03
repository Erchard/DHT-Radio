# AXYCODE DHT — Decentralized 1980s Radio on Rust and WebRTC

A desktop and web transceiver styled after 1980s amateur HF/VHF radios with **live WebRTC voice and zero central server**. Every front-panel control actually works: from the VFO tuning dial and mode filters to squelch and the analog needle S-meter.

- **User Guide (English):** [`USER_GUIDE_EN.md`](./USER_GUIDE_EN.md)
- **AI / IDE assistant guide:** [`AGENTS.md`](./AGENTS.md)

---

## Features

- **Maximum decentralization (no central server):**
  - **Native Rust node (`rust-desktop/`):** embedded `libp2p` (Kademlia DHT + mDNS for LAN discovery + GossipSub + QUIC/TCP + Noise encryption).
  - **Serverless discovery via WebRTC / Nostr:** client connections through public decentralized Nostr relays (`trystero`) + operator gossip over `RTCDataChannel`.
  - **Local P2P bridge (`BroadcastChannel`):** instant WebRTC between tabs on the same machine, even offline.
  - **Manual SDP exchange (Offer/Answer):** fallback P2P channel for direct pairing over any text channel.
- **Real 1980s-style audio DSP (Web Audio API):**
  - Bandpass character per mode: `USB`, `LSB` (300–2650 Hz), `AM` (warm path with light saturation), `FM` (clean discriminator).
  - Atmospheric band noise with slow ionospheric QSB on HF bands.
  - Real **Squelch** that closes the RX path below the signal threshold.
  - Physically modeled needle **S-meter / RF PWR** (RX signal strength and mic modulation on TX).
  - Relay click on `PTT` (or Space), optional `Roger Beep`, and `MONI` sidetone.
- **Practical frequency navigation:**
  - Inertial `VFO DIAL` (circular drag, mouse wheel, arrow keys, step buttons).
  - Clickable band-activity strip on the VFD: see every operator on the band; click jumps to their frequency.
  - Automatic `SCAN` (stops when it finds an active operator).
  - 4 memory channels (`M1–M4`) persisted in `localStorage`.

---

## Architecture and project layout

```text
.
├── index.html                  # Web / Tauri UI entry
├── package.json                # Frontend deps (React 19, Vite 8, Tailwind v4, trystero)
├── src/
│   ├── App.tsx                 # AXYCODE faceplate and audio/P2P coordination
│   ├── index.css               # Chassis, VFD, and keycap styles
│   ├── components/
│   │   ├── AnalogSMeter.tsx    # SVG needle S-meter / RF PWR with spring physics
│   │   ├── RotaryControls.tsx  # Main VFO dial and AF GAIN / SQUELCH pots
│   │   ├── VfdDisplay.tsx      # Phosphor display, band strip, peer roster
│   │   └── UtilityModals.tsx   # P2P network and Rust export modals
│   └── lib/
│       ├── radioTypes.ts       # Bands (40m, 20m, 11m CB, 2m), operator types, formatting
│       ├── radioAudioEngine.ts # Web Audio DSP (filters, noise, squelch, mic compressor)
│       ├── p2pRadio.ts         # Decentralized WebRTC mesh (Nostr + BroadcastChannel + Tauri DHT + SDP)
│       └── rustProjectArchive.ts # Live .zip export of rust-desktop/ sources
└── rust-desktop/               # Native desktop client: Rust + Tauri v2 + libp2p
    ├── Cargo.toml              # Rust crates (tauri 2, libp2p 0.54, tokio)
    ├── build.rs                # Tauri build script
    ├── tauri.conf.json         # Bundle settings for Windows, macOS, Linux
    └── src/
        ├── main.rs             # Tauri commands and async DHT runtime
        └── dht_node.rs         # libp2p node (Kademlia DHT + mDNS + GossipSub + QUIC/TCP)
```

---

## Quick start (web, development)

### Requirements
- **Node.js** `>= 20` (recommended `22 LTS`) and `npm`

### Run locally

```bash
git clone <YOUR_REPOSITORY_URL>
cd <PROJECT_FOLDER>
npm install
npm run dev
```

The app opens at `http://localhost:3000`. To test voice without a second PC, open two browser tabs: they connect automatically via `BroadcastChannel` + `WebRTC`.

### Typecheck and production frontend build

```bash
npm run lint
npm run build
```

> **Note:** The frontend builds into `dist/`, which Tauri picks up for desktop builds (`frontendDist: "../dist"`).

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
   npm install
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
npm install
npm run build
cd rust-desktop
cargo tauri build
```

#### Where to find the app:
- **NSIS installer (`.exe`)**: `rust-desktop\target\release\bundle\nsis\AXYCODE DHT Radio_0.1.0_x64-setup.exe`
- **MSI installer (`.msi`)**: `rust-desktop\target\release\bundle\msi\AXYCODE DHT Radio_0.1.0_x64_en-US.msi`
- Portable binary: `rust-desktop\target\release\axycode-dht-radio.exe`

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
npm install
npm run build
cd rust-desktop
cargo tauri build
```

#### Universal Binary (Intel + Apple Silicon):
```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm install
npm run build
cd rust-desktop
cargo tauri build --target universal-apple-darwin
```

#### Where to find the app:
- **`.dmg` disk image**: `rust-desktop/target/release/bundle/dmg/AXYCODE DHT Radio_0.1.0_aarch64.dmg` (or `universal.dmg`)
- **`.app` package**: `rust-desktop/target/release/bundle/macos/AXYCODE DHT Radio.app`

> **Note on macOS Gatekeeper and the microphone:** if the build is not signed with an Apple Developer certificate, first launch on another Mac may require right-click → *Open*, or `xattr -cr "/Applications/AXYCODE DHT Radio.app"`.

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
npm install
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

1. Click **POWER ON** to power the transceiver, start the audio chain, and join the decentralized mesh.
2. Set your **CALLSIGN** in the top-right corner (e.g. `W1AW` or `UR5XYZ`).
3. Choose a band (**40m**, **20m**, **11m CB**, **2m**) and mode (**USB / LSB / AM / FM**).
4. Tune with the main **VFO DIAL** (drag, scroll, or `←/→`), click signal markers on the green VFD strip, or press **SCAN** to hunt for operators.
5. Adjust **AF GAIN** (volume) and **SQUELCH** (noise gate threshold to mute static when quiet).
6. Hold **HOLD TO TALK (SPACE)** or the **Spacebar** to transmit. Enable **MONI** if you want to hear your own voice through the 1980s TX path.

---

## FAQ and troubleshooting

- **Internet peers never appear on the strip:** make sure the station is on (**POWER ON**) and the firewall is not blocking outbound `wss://` WebSockets to public Nostr relays or UDP for WebRTC STUN (`stun.l.google.com:19302`). For relay-less operation use **P2P Network → Direct relay-less P2P (Manual SDP)**.
- **A peer on another frequency cannot hear you:** WebRTC voice is mixed and sent only to operators tuned within **±2.5 kHz** of your frequency.
- **Microphone does not work in the browser / WebView:** check OS mic permissions for the browser or the `AXYCODE DHT Radio` app (Linux/macOS/Windows) and ensure the web build runs on `HTTPS` or `localhost`.
