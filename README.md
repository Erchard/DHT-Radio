# КВ-84 DHT — Децентралізована радіостанція 80-х на Rust та WebRTC

Десктопний та веб-трансивер у стилі аматорських КХ/УКХ радіостанцій 1980-х років із **живим голосовим WebRTC-зв’язком без центрального сервера**. Кожен елемент керування на передній панелі реально функціонує: від верньєра налаштування частоти та фільтрів модуляції до шумоподавлювача й аналогового стрілочного S-метра.

- **Посібник користувача (Українською):** [`USER_GUIDE_UK.md`](./USER_GUIDE_UK.md)
- **User Guide (English):** [`USER_GUIDE_EN.md`](./USER_GUIDE_EN.md)
- **Гайд для AI-асистентів / IDE:** [`AGENTS.md`](./AGENTS.md)

---

## Можливості

- **Максимальна децентралізація (без центрального сервера):**
  - **Нативний Rust-вузол (`rust-desktop/`):** вбудований `libp2p` (Kademlia DHT + mDNS для автоматичного пошуку в локальній мережі + GossipSub + QUIC/TCP + Noise-шифрування).
  - **Безсерверне виявлення через WebRTC / Nostr:** клієнтське з’єднання через публічні децентралізовані Nostr-релеї (`trystero`) + Gossip-таблиця активних операторів через `RTCDataChannel`.
  - **Локальний P2P міст (`BroadcastChannel`):** миттєве WebRTC-з’єднання між вкладками одного комп’ютера навіть без доступу до інтернету.
  - **Ручний обмін SDP (Manual Offer/Answer):** резервний P2P-канал для прямого з’єднання через будь-який текстовий канал зв’язку.
- **Реальний аудіо-процесор 80-х років (Web Audio API DSP):**
  - Смугові фільтри та характер звучання під кожну модуляцію: `USB`, `LSB` (300–2650 Гц), `AM` (теплий тракт із легким насиченням), `FM` (чіткий дискримінатор).
  - Атмосферний ефірний шум із повільними іоносферними завмираннями (QSB) на КХ-діапазонах.
  - Реальний **Squelch (шумоподавлювач)**, що закриває тракт нижче порогу сигналу.
  - Фізично змодельований стрілочний **S-метр / RF PWR** (рівень сигналу в прийомі та модуляція мікрофона під час передачі).
  - Релейне клацання при натисканні `PTT` (або пробілу), опційний `Roger Beep` та режим самоконтролю `MONI`.
- **Зручний перебір частот:**
  - Інерційний верньєр `VFO DIAL` (перетягування по колу, колесо миші, стрілки клавіатури, кнопки кроку).
  - Клікабельна шкала активності діапазону в VFD-дисплеї: видно всіх операторів у діапазоні, клік миттєво налаштовує станцію на їхню частоту.
  - Автоматичний сканер `SCAN` (зупиняється, щойно знайде активного оператора).
  - 4 канали пам’яті (`M1–M4`) зі збереженням у `localStorage`.

---

## Архітектура та структура проєкту

```text
.
├── index.html                  # Точка входу веб/Tauri інтерфейсу
├── package.json                # Залежності фронтенду (React 19, Vite 8, Tailwind v4, trystero)
├── src/
│   ├── App.tsx                 # Головна панель трансивера КВ-84 та координація аудіо/P2P
│   ├── index.css               # Стилі алюмінієвого шасі, VFD-дисплея та клавіш
│   ├── components/
│   │   ├── AnalogSMeter.tsx    # Стрілочний S-метр / RF PWR на SVG із пружинною фізикою
│   │   ├── RotaryControls.tsx  # Головний верньєр VFO та потенціометри AF GAIN / SQUELCH
│   │   ├── VfdDisplay.tsx      # Люмінесцентний дисплей, шкала діапазону та список пірів
│   │   └── UtilityModals.tsx   # Модальні вікна P2P-мережі та експорту Rust-збірки
│   └── lib/
│       ├── radioTypes.ts       # Діапазони (40m, 20m, 11m CB, 2m), типи операторів, форматування
│       ├── radioAudioEngine.ts # Web Audio DSP (фільтри, шум, squelch, мікрофонний компресор)
│       ├── p2pRadio.ts         # Децентралізований WebRTC-меш (Nostr + BroadcastChannel + Tauri DHT + SDP)
│       └── rustProjectArchive.ts # Генератор .zip архіву вихідного коду rust-desktop/
└── rust-desktop/               # Нативний десктопний клієнт на Rust + Tauri v2 + libp2p
    ├── Cargo.toml              # Конфігурація Rust-крейтів (tauri 2, libp2p 0.54, tokio)
    ├── build.rs                # Скрипт збірки Tauri
    ├── tauri.conf.json         # Налаштування бандлів для Windows, macOS, Linux
    └── src/
        ├── main.rs             # Tauri-команди та запуск асинхронного DHT-рантайму
        └── dht_node.rs         # Вузол libp2p (Kademlia DHT + mDNS + GossipSub + QUIC/TCP)
```

---

## Швидкий старт (Веб-версія для розробки)

### Вимоги
- **Node.js** `>= 20` (рекомендовано `22 LTS`) та `npm`

### Запуск локально

```bash
git clone <URL_ВАШОГО_РЕПОЗИТОРІЮ>
cd <ПАПКА_ПРОЄКТУ>
npm install
npm run dev
```

Додаток відкриється на `http://localhost:3000`. Для перевірки голосу без іншого ПК відкрийте дві вкладки браузера: вони автоматично з’єднаються через `BroadcastChannel` + `WebRTC`.

### Перевірка типів та продакшн-збірка фронтенду

```bash
npm run lint
npm run build
```

> **Примітка:** Готовий фронтенд компілюється в папку `dist/`, яку автоматично підхоплює Tauri під час збірки десктопного додатка (`frontendDist: "../dist"`).

---

## Збірка нативного десктопного додатка (Rust + Tauri v2)

Перед збіркою для **будь-якої** настільної ОС переконайтеся, що встановлено:
1. **Rust** (через [rustup.rs](https://rustup.rs)):
   ```bash
   rustc --version   # рекомендовано >= 1.80
   cargo --version
   ```
2. **Tauri CLI v2**:
   ```bash
   cargo install tauri-cli --version "^2"
   ```
3. **Фронтенд-збірка** (виконується в корені репозиторію перед компіляцією Rust):
   ```bash
   npm install
   npm run build
   ```

---

### 1. Збірка для Windows (Windows 10 / 11, x64 або ARM64)

#### Системні залежності:
1. Встановіть **Microsoft C++ Build Tools** (Visual Studio Installer → робоче навантаження *«Розробка класичних програм на C++» / Desktop development with C++*).
2. Встановіть **WebView2 Runtime** (у Windows 11 встановлений за замовчуванням; для Windows 10 завантажте з [сайту Microsoft](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)).
3. Встановіть **Rust** (`x86_64-pc-windows-msvc`) та **Node.js**.

#### Команди збірки (PowerShell або Terminal):
```powershell
npm install
npm run build
cd rust-desktop
cargo tauri build
```

#### Де шукати готовий додаток:
- Інсталятор **NSIS (`.exe`)**: `rust-desktop\target\release\bundle\nsis\KV-84 DHT Radio_0.1.0_x64-setup.exe`
- Інсталятор **MSI (`.msi`)**: `rust-desktop\target\release\bundle\msi\KV-84 DHT Radio_0.1.0_x64_en-US.msi`
- Портативний виконуваний файл: `rust-desktop\target\release\kv84-dht-radio.exe`

---

### 2. Збірка для macOS (Apple Silicon M1–M4 та Intel)

#### Системні залежності:
1. Встановіть Xcode Command Line Tools:
   ```bash
   xcode-select --install
   ```
2. Встановіть Rust та Node.js (наприклад, через Homebrew або офіційні інсталятори).

#### Збірка під поточну архітектуру (Apple Silicon або Intel):
```bash
npm install
npm run build
cd rust-desktop
cargo tauri build
```

#### Збірка Universal Binary (працює на обох: Intel + Apple Silicon):
```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm install
npm run build
cd rust-desktop
cargo tauri build --target universal-apple-darwin
```

#### Де шукати готовий додаток:
- Образ диска **`.dmg`**: `rust-desktop/target/release/bundle/dmg/KV-84 DHT Radio_0.1.0_aarch64.dmg` (або `universal.dmg`)
- Пакет **`.app`**: `rust-desktop/target/release/bundle/macos/KV-84 DHT Radio.app`

> **Примітка щодо macOS Gatekeeper та мікрофона:** якщо збірка не підписана сертифікатом Apple Developer, при першому запуску на іншому Mac може знадобитися клік правою кнопкою → *Відкрити*, або `xattr -cr "/Applications/KV-84 DHT Radio.app"`.

---

### 3. Збірка для Linux (Ubuntu / Debian, Fedora, Arch)

#### Системні залежності:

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

#### Команди збірки:
```bash
npm install
npm run build
cd rust-desktop
cargo tauri build
```

#### Де шукати готовий додаток:
- **Debian/Ubuntu (`.deb`)**: `rust-desktop/target/release/bundle/deb/`
- **AppImage (`.AppImage`)**: `rust-desktop/target/release/bundle/appimage/`
- **RPM (`.rpm`)**: `rust-desktop/target/release/bundle/rpm/`

---

### Режим розробки десктопного додатка (Hot Dev)

Щоб запускати вікно Tauri одночасно з локальним сервером Vite без повної перезбірки `dist/`:
1. Запустіть веб-сервер у першому терміналі:
   ```bash
   npm run dev
   ```
2. Тимчасово вкажіть `"devUrl": "http://localhost:3000"` у `rust-desktop/tauri.conf.json` (секція `build`) та запустіть у другому терміналі:
   ```bash
   cd rust-desktop
   cargo tauri dev
   ```

---

## Інструкція оператора (як користуватися станцією)

1. Натисніть **POWER ON**, щоб подати живлення на трансивер, запустити аудіо-тракт і під’єднатися до децентралізованої мережі.
2. Вкажіть свій **ПОЗИВНИЙ** у правому верхньому куті (наприклад, `UR5XYZ`).
3. Оберіть діапазон (**40m**, **20m**, **11m CB**, **2m**) та тип модуляції (**USB / LSB / AM / FM**).
4. Перебирайте частоти головним верньєром **VFO DIAL** (крутіть мишею, скролом або стрілками `←/→`), клікайте по мітках сигналів на зеленій шкалі в дисплеї або натисніть **SCAN** для автоматичного пошуку співрозмовників.
5. Відрегулюйте **AF GAIN** (гучність) та **SQUELCH** (поріг шумоподавлювача, щоб прибрати фоновий шум у тиші).
6. Затисніть кнопку **ТРИМАТИ ДЛЯ РОЗМОВИ (SPACE)** або клавішу **Пробіл**, щоб передавати голос. Увімкніть **MONI**, якщо хочете почути обробку власного голосу через тракт 80-х років.

---

## Часті питання та усунення несправностей

- **Інтернет-піри не з’являються на шкалі:** переконайтеся, що станція увімкнена (**POWER ON**), а фаєрвол не блокує вихідні `wss://` WebSocket-з’єднання до публічних Nostr-релеїв або UDP для WebRTC STUN (`stun.l.google.com:19302`). Для роботи без релеїв скористайтеся вікном **P2P Мережа → Пряме P2P з’єднання (Manual SDP)**.
- **Співрозмовник на іншій частоті не чує вас:** голос через WebRTC мікшується та передається лише операторам, налаштованим на вашу частоту в межах смуги пропускання **±2.5 кГц**.
- **Не працює мікрофон у браузері / WebView:** перевірте системні дозволи на мікрофон для браузера або додатку `KV-84 DHT Radio` (у Linux/macOS/Windows) і переконайтеся, що веб-версія запущена по `HTTPS` або `localhost`.
