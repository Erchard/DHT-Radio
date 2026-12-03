const MORSE_MAP = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  0: '-----',
  1: '.----',
  2: '..---',
  3: '...--',
  4: '....-',
  5: '.....',
  6: '-....',
  7: '--...',
  8: '---..',
  9: '----.',
  ' ': ' ',
};

/**
 * @param {string} text
 * @returns {Array<{kind:'tone'|'silence', units:number}>}
 */
export function textToMorseEvents(text) {
  const events = [];
  const words = text
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .trim()
    .split(/\s+/);

  for (let wi = 0; wi < words.length; wi++) {
    const word = words[wi];
    for (let ci = 0; ci < word.length; ci++) {
      const code = MORSE_MAP[word[ci]];
      if (!code) continue;
      for (let si = 0; si < code.length; si++) {
        const ch = code[si];
        events.push({ kind: 'tone', units: ch === '.' ? 1 : 3 });
        if (si < code.length - 1) {
          events.push({ kind: 'silence', units: 1 });
        }
      }
      if (ci < word.length - 1) {
        events.push({ kind: 'silence', units: 3 });
      }
    }
    if (wi < words.length - 1) {
      events.push({ kind: 'silence', units: 7 });
    }
  }
  return events;
}

/**
 * Build one looping PCM Int16 buffer for the Morse message.
 * @param {object} opts
 * @param {string} opts.message
 * @param {number} opts.wpm
 * @param {number} opts.toneHz
 * @param {number} opts.sampleRate
 * @param {number} opts.amplitude 0..1
 * @param {number} opts.loopGapMs silence after message before repeat
 */
export function buildMorsePcmLoop({
  message,
  wpm,
  toneHz,
  sampleRate,
  amplitude,
  loopGapMs,
}) {
  // PARIS standard: 50 units per word; unit ms = 1200 / WPM
  const unitMs = 1200 / Math.max(5, wpm);
  const unitSamples = Math.max(1, Math.round((sampleRate * unitMs) / 1000));
  const events = textToMorseEvents(message);
  const gapUnits = Math.max(1, Math.round(loopGapMs / unitMs));
  events.push({ kind: 'silence', units: gapUnits });

  let totalSamples = 0;
  for (const ev of events) {
    totalSamples += ev.units * unitSamples;
  }

  const pcm = new Int16Array(totalSamples);
  let cursor = 0;
  let phase = 0;
  const twoPi = Math.PI * 2;
  const gain = Math.max(0, Math.min(1, amplitude)) * 32767;

  for (const ev of events) {
    const n = ev.units * unitSamples;
    if (ev.kind === 'silence') {
      cursor += n;
      continue;
    }
    for (let i = 0; i < n; i++) {
      // Soft edges to reduce clicks (~2ms)
      const edge = Math.min(i, n - 1 - i, Math.floor(sampleRate * 0.002));
      const env = edge < Math.floor(sampleRate * 0.002) ? edge / Math.floor(sampleRate * 0.002) : 1;
      const sample = Math.sin(phase) * gain * env;
      pcm[cursor++] = sample | 0;
      phase += (twoPi * toneHz) / sampleRate;
      if (phase > twoPi) phase -= twoPi;
    }
  }

  return { pcm, sampleRate, unitMs, durationMs: (totalSamples / sampleRate) * 1000 };
}
