# КВ-84 DHT — Десктопний додаток на Rust (Windows / macOS)

Децентралізована аматорська радіостанція у стилі 1980-х років на базі **Rust + Tauri v2 + libp2p (Kademlia DHT + mDNS + GossipSub) + WebRTC**.

## Встановлення та збірка з вихідного коду

1. Встановіть Rust: https://rustup.rs
2. Встановіть Node.js (для збірки фронтенду трансивера): https://nodejs.org
3. Встановіть Tauri CLI:
   ```bash
   cargo install tauri-cli
   ```
4. Зберіть веб-інтерфейс у корені проєкту та скомпілюйте нативний бінарний файл для Windows або macOS:
   ```bash
   npm install
   npm run build
   cd rust-desktop
   cargo tauri build
   ```

Готовий інсталятор з'явиться у:
- **Windows**: `rust-desktop/target/release/bundle/msi/` та `nsis/`
- **macOS**: `rust-desktop/target/release/bundle/dmg/` та `macos/KV-84 DHT Radio.app`
