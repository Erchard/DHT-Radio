const BANDS = {
  '40m': { minKhz: 7000, maxKhz: 7300, stepKhz: 5, mode: 'LSB' },
  '20m': { minKhz: 14000, maxKhz: 14350, stepKhz: 5, mode: 'USB' },
  '11m': { minKhz: 26965, maxKhz: 27405, stepKhz: 10, mode: 'AM' },
  '2m': { minKhz: 144000, maxKhz: 146000, stepKhz: 25, mode: 'FM' },
};

const BAND_ORDER = ['40m', '20m', '11m', '2m'];

// Beacon defaults to a fixed calling frequency (14.200 MHz USB on 20m).
// Set STATION_LOCK_TUNE=0 only if you intentionally want a random in-band QRG.
const forceFixed =
  process.env.STATION_LOCK_TUNE !== '0' &&
  process.env.STATION_LOCK_TUNE !== 'false';

const tune = forceFixed
  ? {
      bandId: process.env.STATION_BAND || '20m',
      freqKhz: Number(process.env.STATION_FREQ_KHZ || 14200),
      mode: process.env.STATION_MODE || 'USB',
    }
  : (() => {
      const bandId = process.env.STATION_BAND || '20m';
      const band = BANDS[bandId] || BANDS['20m'];
      const minStep = Math.ceil(band.minKhz / band.stepKhz);
      const maxStep = Math.floor(band.maxKhz / band.stepKhz);
      const freqKhz =
        (minStep + Math.floor(Math.random() * (maxStep - minStep + 1))) *
        band.stepKhz;
      return {
        bandId: BANDS[bandId] ? bandId : '20m',
        freqKhz,
        mode: band.mode,
      };
    })();

export const config = {
  // Must match client mesh identity (currently shared with AI Studio build)
  appId: process.env.STATION_APP_ID || 'kv84-dht-radio-v1',
  roomId: process.env.STATION_ROOM_ID || 'ether-global-mesh',

  // Stable across restarts so clients don't see a "new" phantom operator
  operatorId:
    process.env.STATION_OPERATOR_ID || 'a0000000-0000-4000-8000-axycode000001',

  callsign: process.env.STATION_CALLSIGN || 'AXYCW',
  bandId: tune.bandId,
  freqKhz: tune.freqKhz,
  mode: process.env.STATION_MODE || tune.mode,

  message: process.env.STATION_MESSAGE || 'AXYCODE AXYGATE',

  // Classic CW sidetone
  toneHz: Number(process.env.STATION_TONE_HZ || 700),
  wpm: Number(process.env.STATION_WPM || 18),
  sampleRate: Number(process.env.STATION_SAMPLE_RATE || 48000),
  amplitude: Number(process.env.STATION_AMPLITUDE || 0.35),

  // Pause between full message repeats (ms of silence after message)
  loopGapMs: Number(process.env.STATION_LOOP_GAP_MS || 4000),

  beaconIntervalMs: Number(process.env.STATION_BEACON_MS || 3500),

  relays: (
    process.env.STATION_RELAYS ||
    'wss://axygate.com/nostr,wss://relay.damus.io,wss://nos.lol,wss://relay.snort.social,wss://relay.primal.net'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  iceServers: [
    {
      urls: [
        'stun:axygate.com:3478',
        'turn:axygate.com:3478?transport=udp',
        'turn:axygate.com:3478?transport=tcp',
        'turns:axygate.com:5349?transport=tcp',
      ],
      username: 'axycode',
      credential: '32496a89b164e8c3550d3681',
    },
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};
