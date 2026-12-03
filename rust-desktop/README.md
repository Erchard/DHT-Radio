# AXYCODE DHT — Rust Desktop App (Windows / macOS)

A decentralized 1980s-style amateur radio transceiver built on **Rust + Tauri v2 + libp2p (Kademlia DHT + mDNS + GossipSub) + WebRTC**.

## Install and build from source

1. Install Rust: https://rustup.rs
2. Install Node.js (to build the transceiver frontend): https://nodejs.org
3. Install Tauri CLI:
   ```bash
   cargo install tauri-cli
   ```
4. Build the web UI at the repo root, then compile the native binary for Windows or macOS:
   ```bash
   npm install
   npm run build
   cd rust-desktop
   cargo tauri build
   ```

The finished installer appears under:
- **Windows**: `rust-desktop/target/release/bundle/msi/` and `nsis/`
- **macOS**: `rust-desktop/target/release/bundle/dmg/` and `macos/AXYCODE DHT Radio.app`
