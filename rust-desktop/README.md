# AXYCODE DHT — Rust Desktop App (Windows / macOS / Linux)

Native shell for the AXYCODE DHT transceiver: **Rust + Tauri v2 + libp2p (Kademlia DHT + mDNS + GossipSub) + WebRTC**.

Live web counterpart: [https://axygate.com](https://axygate.com). Full OS-specific build notes live in the root [`README.md`](../README.md).

## Install and build from source

1. Install Rust: https://rustup.rs
2. Install Node.js (to build the transceiver frontend): https://nodejs.org
3. Install Tauri CLI:
   ```bash
   cargo install tauri-cli --version "^2"
   ```
4. Build the web UI at the repo root, then compile the native binary:
   ```bash
   npm install --legacy-peer-deps
   npm run build
   cd rust-desktop
   cargo tauri build
   ```

The finished installer appears under:
- **Windows**: `rust-desktop/target/release/bundle/msi/` and `nsis/`
- **macOS**: `rust-desktop/target/release/bundle/dmg/` and `macos/`
- **Linux**: `rust-desktop/target/release/bundle/deb/`, `appimage/`, `rpm/`
