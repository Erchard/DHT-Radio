# KV-84 DHT User Guide (English)

Welcome to **KV-84 DHT** — a serverless, decentralized voice radio transceiver styled after 1980s amateur HF/VHF hardware.

> **Note on Panel Silkscreen:** The transceiver hardware faceplate uses classic Ukrainian/international amateur radio labels (`ПОЗИВНИЙ` = Callsign, `ДІАПАЗОН` = Band, `МОДУЛЯЦІЯ` = Mode, `КРОК` = Step, `КАНАЛИ ПАМ’ЯТІ` = Memory). Every control and its exact screen label is explained below.

---

## Part 1. Quick Start (One Optimal Path)

If you are launching the transceiver for the first time and want to get on the air immediately, follow these 5 steps:

1. **Set your Callsign:** Type a handle (up to 10 characters, e.g., `W1AW` or `UR5XYZ`) into the **`ПОЗИВНИЙ:`** field in the top-right corner.
2. **Turn the Radio On:** Click **`POWER ON`** on the left panel. The phosphor VFD display and warm amber analog S-meter will light up, and you will hear subtle atmospheric radio static.
3. **Find an Online Operator:**
   - Look at the **green band spectrum strip** inside the main display — any vertical marker with a callsign represents a live peer on the current band. Click any marker to jump directly to their frequency.
   - Or click **`SCAN`** to automatically sweep across the band until the radio locks onto an active operator.
   - To see operators across **all bands at once**, click **`P2P Мережа`** in the top bar.
4. **Adjust Volume & Squelch:** If background static is distracting when nobody is talking, drag the **`SQUELCH`** knob upward (around `25–35%`) until the noise mutes cleanly during silence. Adjust **`AF GAIN`** for comfortable listening volume.
5. **Talk Over Voice:** Press and hold the large **`ТРИМАТИ ДЛЯ РОЗМОВИ (SPACE)`** button — or hold the **`Spacebar`** — speak into your microphone, and release to listen (your browser/OS will prompt for microphone permission on your first transmission).

> **Solo Quick-Test Tip:** Open a second browser tab at the same URL. Both radios will discover each other within a second over the local `BroadcastChannel` + WebRTC bridge so you can test tuning, squelch, and two-way voice immediately.

---

## Part 2. Complete Reference of Every Control & Feature

There are zero decorative controls on the front panel — every switch, knob, meter, and display segment directly controls real audio DSP or decentralized P2P networking.

### 2.1. Top Utility Bar

| Control | Function |
| :--- | :--- |
| **`P2P Мережа (N)`** | Shows the number of direct WebRTC peers. Clicking opens the decentralized network inspector, the global cross-band roster of online operators, and the Manual SDP direct-pairing tool. |
| **`Rust Desktop (Win / Mac)`** | Opens instructions and one-click `.zip` export for the native `Rust + Tauri v2 + libp2p (Kademlia DHT + mDNS)` desktop build for Windows and macOS. |
| **`ПОЗИВНИЙ:`** | Your on-air callsign (up to 10 uppercase characters). Saved automatically to `localStorage` and broadcast in your P2P presence beacons. |

---

### 2.2. Left Panel (Power, Metering & Voice Transmission)

#### `POWER ON` / `POWER OFF` Switch
- Powers the transceiver on (`13.8V DC`) or off (`0.0V`).
- Turning ON initializes the Web Audio DSP chain (band static, mode filters, squelch gate, S-meter) and connects the decentralized P2P mesh (public Nostr relays, local `BroadcastChannel`, and in desktop builds, the Rust `libp2p` Kademlia DHT node).
- Turning OFF cleanly releases microphone capture and closes all peer connections.

#### Analog S-Meter / RF Power Gauge (`AnalogSMeter`)
A spring-damped moving-coil analog needle meter:
- **Receive Mode (`RX SIG`, green indicator):** Displays signal strength from `S1–S9` up to `+20/+40 dB`, driven by the atmospheric noise floor, nearby carrier presence, and real incoming WebRTC audio RMS.
- **Transmit Mode (`TX RF`, red indicator):** Displays RF carrier output and real-time voice modulation from your microphone (`RF PWR 0–100%`).

#### `AF GAIN` & `SQUELCH` Rotary Knobs
Drag **up/down**, scroll the mouse wheel, or focus and use arrow keys:
- **`AF GAIN` (0–100%):** Master receiver output volume (controls static, incoming peer voices, Roger Beep, and tuning clicks).
- **`SQUELCH` (0–100%):** Noise gate threshold:
  - At `0–4%`, squelch stays wide open so you hear continuous static (best when hunting faint signals).
  - At `20–40%`, static mutes during silence and opens instantly whenever an operator transmits on your frequency.
  - At `80–100%`, only very strong signals break through.

#### `MONI`, `ROGER`, and `TX LOCK` Switches
- **`MONI` (TX Monitor):** Routes your processed microphone signal back into your speakers/headphones while transmitting so you can verify your voice level and 1980s bandpass character.
- **`ROGER` (Roger Beep):** Enabled by default. Plays a classic two-tone courtesy beep when you release PTT, signaling to the other operator that you finished speaking.
- **`TX LOCK` (Transmit Latch):** Hands-free transmit toggle. Click once to stay in transmit mode without holding `Space`, and click again (or tap PTT) to return to receive.

#### `ТРИМАТИ ДЛЯ РОЗМОВИ (SPACE)` (Push-To-Talk / PTT)
- **Half-Duplex Operation:** Holding PTT (or pressing `Spacebar` when not typing in an input box) triggers a synthesized mechanical relay click, mutes RX static, and streams your microphone through a `280–3000 Hz` vintage voice bandpass + compressor over WebRTC to all peers tuned within **±2.5 kHz** of your frequency.

---

### 2.3. Right Panel (VFD Display, Tuning Dial & Band Matrix)

#### Phosphor VFD Display (`VfdDisplay`)
1. **Top Annunciator Strip:** Shows `RX VFO-A` / `TX ON AIR`, active band, modulation (`USB` / `LSB` / `AM` / `FM`), `STEP`, `SCANNING`, `MONI`, `ROGER`, and `SQL` percentage.
2. **Main Frequency Readout:** Displays exact tuned frequency (`MHz.kHz.tenths`, e.g., `14.200.0 MHz`) alongside live counters: `В ЕФІРІ` (total operators on current band) and `НА ЧАСТОТІ` (operators on your current frequency).
3. **Interactive Band Spectrum Strip:**
   - Amber vertical line = your current VFO frequency.
   - Green blips = online operators in this band.
   - Red blips = operators actively transmitting voice right now.
   - **Click any blip** to tune straight to that operator's frequency and mode.
4. **On-Frequency Operator Roster:** Lists peers within ±2.5 kHz (`ПЕРЕДАЄ ГОЛОС` = transmitting, `НА ПРИЙОМІ` = listening). If your frequency is quiet while others are active elsewhere in the band, a quick-jump link (`Перейти до <CALLSIGN>`) appears.

#### Weighted `VFO DIAL` & `- / + кГц` Step Buttons
- **Circular Drag:** Grab the knurled flywheel (or finger dimple) and spin clockwise/counter-clockwise (14° per tuning step with mechanical detent clicks).
- **Mouse Wheel & Keyboard:** Hover and scroll, or focus the dial and press `ArrowLeft`/`ArrowRight` (`ArrowUp`/`ArrowDown`).
- **Wrap-Around:** Tuning past a band boundary wraps cleanly to the opposite end of that band.

#### Bands (`ДІАПАЗОН / BAND`)
- **`40m` (7.000 – 7.300 MHz):** Regional/evening HF band. Default `7.080 MHz`, `LSB`, `5 kHz` step, ionospheric QSB fading.
- **`20m` (14.000 – 14.350 MHz):** Classic international DX band. Default `14.200 MHz`, `USB`, `5 kHz` step, ionospheric QSB fading.
- **`11m CB` (26.965 – 27.405 MHz):** Citizens Band. Default `27.185 MHz` (Channel 19), `AM`, `10 kHz` step.
- **`2m` (144.000 – 146.000 MHz):** Local VHF band. Default `145.500 MHz` (calling frequency), `FM`, `25 kHz` step, steady FM discriminator noise floor.

#### Modulation Modes (`МОДУЛЯЦІЯ / MODE`)
Changes the real Web Audio receiver DSP filter curve:
- **`USB` / `LSB` (Single Sideband):** Tight, punchy `300–2650 Hz` voice passband.
- **`AM` (Amplitude Modulation):** Warmer `250–3800 Hz` curve with subtle analog saturation.
- **`FM` (Frequency Modulation):** Crisp, clean `300–3400 Hz` voice passband.

#### Tuning Step (`КРОК / STEP кГц`) & `SCAN`
- **`1`, `5`, `10`, `25`, `100` kHz:** Controls how far each VFO detent or `SCAN` tick moves.
- **`SCAN` / `СТОП`:** Automatically steps through the current band every `160 ms` and stops immediately when an online peer is detected within ±2.5 kHz.

#### Memory Channels (`MEM` & `M1–M4`)
- **Recall:** Click `M1`, `M2`, `M3`, or `M4` to jump to a stored band, frequency, and mode.
- **Save:** Tune to your desired frequency/mode → click **`MEM`** (lights red) → click **`M1–M4`**. Saved persistently in `localStorage`.

---

## Part 3. Real-World Operating Scenarios

### Case 1. Finding Anyone Online Right Now
1. Click **`POWER ON`** and wait 2–4 seconds for decentralized relays to connect.
2. Check **`P2P Мережа (N)`** in the top bar and click it to open the **global cross-band operator table** (`Усі активні оператори в ефірі`).
3. Click **`Налаштуватися`** next to any operator to jump straight to their band, frequency, and mode — or pick a band like `20m` and click **`SCAN`** to sweep for signals the classic way.

### Case 2. Finding a Specific Friend
1. Agree on a callsign beforehand (e.g., your friend sets `ПОЗИВНИЙ:` to `K2MIKE` and turns `POWER ON`).
2. Open **`P2P Мережа`** and look for `K2MIKE` in the live operator list (they will show up regardless of which band they are currently tuned to).
3. Click **`Налаштуватися`** next to `K2MIKE` to tune directly onto their frequency.

### Case 3. Letting Others Find You (Scheduling a QSO / "Sked")
Because there is no central server or chatroom list, **frequency + band + callsign** is your meeting point:
1. Pick an empty frequency (for example: **Band `20m`, Frequency `14.230 MHz`, Mode `USB`**, or **Band `11m CB`, `27.205 MHz`, `AM`**).
2. Share those details with your group or friend:
   > *"On air on KV-84 DHT · Callsign: `W1BOB` · Band: `20m` · Freq: `14.230 MHz` (`USB`)"*
3. Keep `POWER ON` active. Your radio broadcasts presence beacons every 3.5 seconds so anyone on the decentralized mesh sees your callsign on the spectrum strip and in `P2P Мережа`.
4. Save your group's regular hangout frequency to **`M1`** via **`MEM` → `M1`** for one-click access next time.

### Case 4. Connecting When Public Relays Are Blocked (Manual SDP Exchange)
If `Nostr-вузли` shows `0/4` due to a strict firewall or offline intranet, you can still establish a pure serverless WebRTC voice link:
1. Both operators turn **`POWER ON`** and open **`P2P Мережа`**.
2. **Operator A** clicks **`1. Створити Offer`**, clicks **`Копіювати Offer`**, and sends that text string to Operator B via any messenger.
3. **Operator B** pastes the Offer into the text box, clicks **`2. Прийняти Offer → Answer`**, clicks **`Копіювати Answer`**, and sends the Answer back.
4. **Operator A** pastes the Answer into the text box and clicks **`3. Застосувати Answer`**.
5. Both radios will immediately exchange beacons and route live WebRTC voice whenever tuned to the same frequency.

### Case 5. Realistic Tuning & Standby Monitoring (`±2.5 kHz` & `SQUELCH`)
- **Off-Center Passband Realism:** If a peer is on `14.200.0 MHz` and you are tuned to `14.201.5 MHz`, you will hear them quieter and slightly frequency-shifted (just like slight VFO detuning on analog hardware). Center your VFO on their exact frequency for full clarity.
- **Silent Standby:** Set `SQUELCH` around `25–30%` and leave the transceiver powered on while working. Static stays completely silent until another operator keys up on your frequency, immediately opening the squelch gate.

### Case 6. Testing Your Microphone Solo Before Talking
1. Turn **`POWER ON`**.
2. Toggle **`MONI`** on.
3. Toggle **`TX LOCK`** (or hold **`Spacebar`**) and speak into your mic.
4. You will hear your own voice processed through the 1980s bandpass filter and compressor, and the `RF PWR` needle will swing with your voice.
5. **Remember to turn `TX LOCK` and `MONI` off** afterward to avoid speaker feedback during normal QSOs.
