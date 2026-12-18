export type BandId = '40m' | '20m' | '11m' | '2m';

export type RadioMode = 'USB' | 'LSB' | 'AM' | 'FM';

export interface BandDefinition {
  id: BandId;
  label: string;
  shortLabel: string;
  minKhz: number;
  maxKhz: number;
  defaultKhz: number;
  defaultMode: RadioMode;
  defaultStepKhz: number;
  /** Atmospheric ionospheric fading characteristic */
  ionosphericQsb: boolean;
}

export const BANDS: Record<BandId, BandDefinition> = {
  '40m': {
    id: '40m',
    label: '40m HF (7 MHz)',
    shortLabel: '40m',
    minKhz: 7000,
    maxKhz: 7300,
    defaultKhz: 7080,
    defaultMode: 'LSB',
    defaultStepKhz: 5,
    ionosphericQsb: true,
  },
  '20m': {
    id: '20m',
    label: '20m DX (14 MHz)',
    shortLabel: '20m',
    minKhz: 14000,
    maxKhz: 14350,
    defaultKhz: 14200,
    defaultMode: 'USB',
    defaultStepKhz: 5,
    ionosphericQsb: true,
  },
  '11m': {
    id: '11m',
    label: '11m CB (27 MHz)',
    shortLabel: '11m CB',
    minKhz: 26965,
    maxKhz: 27405,
    defaultKhz: 27185,
    defaultMode: 'AM',
    defaultStepKhz: 10,
    ionosphericQsb: true,
  },
  '2m': {
    id: '2m',
    label: '2m VHF (144 MHz)',
    shortLabel: '2m',
    minKhz: 144000,
    maxKhz: 146000,
    defaultKhz: 145500,
    defaultMode: 'FM',
    defaultStepKhz: 25,
    ionosphericQsb: false,
  },
};

export const BAND_ORDER: BandId[] = ['40m', '20m', '11m', '2m'];

export const STEP_OPTIONS_KHZ = [1, 5, 10, 25, 100] as const;

export interface MemoryChannel {
  slot: number;
  bandId: BandId;
  freqKhz: number;
  mode: RadioMode;
}

export interface RemoteOperator {
  operatorId: string;
  peerId: string;
  callsign: string;
  bandId: BandId;
  freqKhz: number;
  mode: RadioMode;
  transmitting: boolean;
  videoEnabled: boolean;
  audioLevel: number;
  lastSeen: number;
  transport: 'nostr-webrtc' | 'local-webrtc' | 'gossip';
  connected: boolean;
}

export interface NetworkStats {
  relaysTotal: number;
  relaysConnected: number;
  directPeers: number;
  knownOperators: number;
  localBridgeActive: boolean;
}

export function formatFreqMhz(freqKhz: number): {
  mhz: string;
  khz: string;
  hundreds: string;
} {
  const clamped = Math.max(0, Math.round(freqKhz * 10) / 10);
  const mhzInt = Math.floor(clamped / 1000);
  const khzRem = Math.floor(clamped % 1000);
  const tenths = Math.round((clamped - Math.floor(clamped)) * 10) % 10;
  return {
    mhz: String(mhzInt).padStart(3, ' '),
    khz: String(khzRem).padStart(3, '0'),
    hundreds: String(tenths),
  };
}

export function generateDefaultCallsign(): string {
  const prefixes = ['UR5', 'UT4', 'UX1', 'US7', 'UW3', 'EW2', 'SP5', 'DL1'];
  const suffixChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const s1 = suffixChars[Math.floor(Math.random() * suffixChars.length)];
  const s2 = suffixChars[Math.floor(Math.random() * suffixChars.length)];
  const s3 = suffixChars[Math.floor(Math.random() * suffixChars.length)];
  return `${prefix}${s1}${s2}${s3}`;
}

/** Random in-band frequency on 20m for first-time VFO (not persisted). */
export function generateRandomTune(): {
  bandId: BandId;
  freqKhz: number;
  mode: RadioMode;
  stepKhz: number;
} {
  // New operators always land on 20m so SCAN / spectrum stay discoverable together.
  const bandId: BandId = '20m';
  const band = BANDS[bandId];
  const step = band.defaultStepKhz;
  const minStep = Math.ceil(band.minKhz / step);
  const maxStep = Math.floor(band.maxKhz / step);
  const freqKhz = (minStep + Math.floor(Math.random() * (maxStep - minStep + 1))) * step;
  return {
    bandId,
    freqKhz: Math.round(freqKhz * 10) / 10,
    mode: band.defaultMode,
    stepKhz: step,
  };
}

export function bandForFrequency(freqKhz: number): BandId {
  for (const id of BAND_ORDER) {
    const b = BANDS[id];
    if (freqKhz >= b.minKhz && freqKhz <= b.maxKhz) {
      return id;
    }
  }
  return '20m';
}

export const DEFAULT_MEMORIES: MemoryChannel[] = [
  { slot: 1, bandId: '20m', freqKhz: 14200, mode: 'USB' },
  { slot: 2, bandId: '40m', freqKhz: 7080, mode: 'LSB' },
  { slot: 3, bandId: '11m', freqKhz: 27185, mode: 'AM' },
  { slot: 4, bandId: '2m', freqKhz: 145500, mode: 'FM' },
];
