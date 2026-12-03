import { BandId, BANDS, RadioMode } from '@axycode/radio-types';

interface RemoteStreamNodes {
  source: MediaStreamAudioSourceNode;
  gain: GainNode;
  analyser: AnalyserNode;
  detuneFilter: BiquadFilterNode;
  audioEl: HTMLAudioElement;
}

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const nSamples = 44100;
  const buffer = new ArrayBuffer(nSamples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < nSamples; ++i) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export class RadioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rxBus: GainNode | null = null;
  private rxBandpass: BiquadFilterNode | null = null;
  private rxHighcut: BiquadFilterNode | null = null;
  private rxSaturation: WaveShaperNode | null = null;
  private squelchGate: GainNode | null = null;
  private staticGain: GainNode | null = null;
  private staticSource: AudioBufferSourceNode | null = null;
  private qsbGain: GainNode | null = null;
  private qsbLfo: OscillatorNode | null = null;

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micGateGain: GainNode | null = null;
  private micMonitorGain: GainNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private txDestination: MediaStreamAudioDestinationNode | null = null;

  private remoteNodes = new Map<string, RemoteStreamNodes>();
  private analyserData = new Uint8Array(256);

  private powered = false;
  private mode: RadioMode = 'USB';
  private bandId: BandId = '20m';
  private volume = 0.72; // 0..1
  private squelch = 0.25; // 0..1
  private transmitting = false;
  private monitorEnabled = false;
  private squelchWasOpen = false;

  public async powerOn(): Promise<void> {
    if (this.powered && this.ctx) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master volume
    const masterGain = ctx.createGain();
    masterGain.gain.value = this.volume * 0.85;
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    // Receiver chain: rxBus -> bandpass -> highcut -> saturation -> squelchGate -> masterGain
    const rxBus = ctx.createGain();
    rxBus.gain.value = 1.0;

    const rxBandpass = ctx.createBiquadFilter();
    rxBandpass.type = 'bandpass';
    rxBandpass.frequency.value = 1350;
    rxBandpass.Q.value = 1.1;

    const rxHighcut = ctx.createBiquadFilter();
    rxHighcut.type = 'lowpass';
    rxHighcut.frequency.value = 2800;

    const rxSaturation = ctx.createWaveShaper();
    rxSaturation.curve = makeDistortionCurve(6);
    rxSaturation.oversample = '2x';

    const squelchGate = ctx.createGain();
    squelchGate.gain.value = 1.0;

    rxBus.connect(rxBandpass);
    rxBandpass.connect(rxHighcut);
    rxHighcut.connect(rxSaturation);
    rxSaturation.connect(squelchGate);
    squelchGate.connect(masterGain);

    this.rxBus = rxBus;
    this.rxBandpass = rxBandpass;
    this.rxHighcut = rxHighcut;
    this.rxSaturation = rxSaturation;
    this.squelchGate = squelchGate;

    // Atmospheric static noise generator (4-second looping pink/white blend)
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      const pink = (b0 + b1 + b2 + white * 0.1848) * 0.11;
      // Blend pink ionospheric rumble + white HF hiss + occasional tiny atmospheric crackle
      const crackle = Math.random() > 0.9994 ? (Math.random() * 2 - 1) * 0.45 : 0;
      data[i] = pink * 0.65 + white * 0.055 + crackle;
    }

    const staticSource = ctx.createBufferSource();
    staticSource.buffer = buffer;
    staticSource.loop = true;

    const qsbGain = ctx.createGain();
    qsbGain.gain.value = 1.0;

    const qsbLfo = ctx.createOscillator();
    qsbLfo.type = 'sine';
    qsbLfo.frequency.value = 0.22;
    const qsbDepth = ctx.createGain();
    qsbDepth.gain.value = 0.22;
    qsbLfo.connect(qsbDepth);
    qsbDepth.connect(qsbGain.gain);
    qsbLfo.start();

    const staticGain = ctx.createGain();
    staticGain.gain.value = 0.14;

    staticSource.connect(qsbGain);
    qsbGain.connect(staticGain);
    staticGain.connect(rxBus);
    staticSource.start();

    this.staticSource = staticSource;
    this.staticGain = staticGain;
    this.qsbGain = qsbGain;
    this.qsbLfo = qsbLfo;

    // Output stream destination for WebRTC TX
    this.txDestination = ctx.createMediaStreamDestination();

    this.powered = true;
    this.applyModeCurve();
    this.applyBandCharacter();
    this.evaluateSquelch(0);
  }

  public async powerOff(): Promise<void> {
    this.powered = false;
    this.setTransmitting(false);

    for (const [id] of this.remoteNodes) {
      this.removeRemoteStream(id);
    }

    try {
      this.staticSource?.stop();
      this.qsbLfo?.stop();
    } catch {
      // ignore already stopped
    }

    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }

    if (this.ctx) {
      await this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.rxBus = null;
    this.txDestination = null;
    this.micSource = null;
    this.micGateGain = null;
    this.micMonitorGain = null;
    this.micAnalyser = null;
  }

  public async ensureMicrophone(): Promise<MediaStream | null> {
    if (!this.ctx || !this.txDestination) return null;
    if (this.micStream && this.txDestination) {
      return this.txDestination.stream;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      this.micStream = stream;

      const src = this.ctx.createMediaStreamSource(stream);
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 280;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3000;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -24;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.12;

      const gate = this.ctx.createGain();
      gate.gain.value = this.transmitting ? 1.15 : 0;

      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 256;

      const monitor = this.ctx.createGain();
      monitor.gain.value = this.transmitting && this.monitorEnabled ? 0.45 : 0;

      src.connect(hp);
      hp.connect(lp);
      lp.connect(comp);
      comp.connect(gate);
      gate.connect(analyser);
      gate.connect(this.txDestination);
      if (this.masterGain) {
        gate.connect(monitor);
        monitor.connect(this.masterGain);
      }

      this.micSource = src;
      this.micGateGain = gate;
      this.micAnalyser = analyser;
      this.micMonitorGain = monitor;

      return this.txDestination.stream;
    } catch {
      return null;
    }
  }

  public getOutboundStream(): MediaStream | null {
    return this.txDestination?.stream ?? null;
  }

  public setMode(mode: RadioMode): void {
    this.mode = mode;
    this.applyModeCurve();
  }

  public setBand(bandId: BandId): void {
    this.bandId = bandId;
    this.applyBandCharacter();
  }

  public setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.85, this.ctx.currentTime, 0.02);
    }
  }

  public setSquelch(val: number): void {
    this.squelch = Math.max(0, Math.min(1, val));
  }

  public setMonitor(enabled: boolean): void {
    this.monitorEnabled = enabled;
    if (this.micMonitorGain && this.ctx) {
      const target = this.transmitting && enabled ? 0.45 : 0;
      this.micMonitorGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    }
  }

  public setTransmitting(tx: boolean, playRoger = false): void {
    if (this.transmitting === tx) return;
    this.transmitting = tx;

    if (this.ctx) {
      this.playRelayClick(tx);
      if (!tx && playRoger) {
        this.playRogerBeep();
      }
      if (this.micGateGain) {
        this.micGateGain.gain.setTargetAtTime(tx ? 1.15 : 0, this.ctx.currentTime, 0.01);
      }
      if (this.micMonitorGain) {
        this.micMonitorGain.gain.setTargetAtTime(
          tx && this.monitorEnabled ? 0.45 : 0,
          this.ctx.currentTime,
          0.015
        );
      }
      // Mute RX static & remote audio while transmitting (half-duplex transceiver behavior)
      if (this.rxBus) {
        this.rxBus.gain.setTargetAtTime(tx ? 0.0 : 1.0, this.ctx.currentTime, 0.015);
      }
    }
  }

  private applyModeCurve(): void {
    if (!this.ctx || !this.rxBandpass || !this.rxHighcut || !this.rxSaturation || !this.staticGain) {
      return;
    }
    const now = this.ctx.currentTime;
    switch (this.mode) {
      case 'USB':
      case 'LSB':
        this.rxBandpass.frequency.setTargetAtTime(1380, now, 0.04);
        this.rxBandpass.Q.setTargetAtTime(1.15, now, 0.04);
        this.rxHighcut.frequency.setTargetAtTime(2650, now, 0.04);
        this.rxSaturation.curve = makeDistortionCurve(8);
        this.staticGain.gain.setTargetAtTime(0.16, now, 0.04);
        break;
      case 'AM':
        this.rxBandpass.frequency.setTargetAtTime(1100, now, 0.04);
        this.rxBandpass.Q.setTargetAtTime(0.65, now, 0.04);
        this.rxHighcut.frequency.setTargetAtTime(3800, now, 0.04);
        this.rxSaturation.curve = makeDistortionCurve(12);
        this.staticGain.gain.setTargetAtTime(0.19, now, 0.04);
        break;
      case 'FM':
        this.rxBandpass.frequency.setTargetAtTime(1450, now, 0.04);
        this.rxBandpass.Q.setTargetAtTime(0.75, now, 0.04);
        this.rxHighcut.frequency.setTargetAtTime(3400, now, 0.04);
        this.rxSaturation.curve = makeDistortionCurve(3);
        this.staticGain.gain.setTargetAtTime(0.13, now, 0.04);
        break;
    }
  }

  private applyBandCharacter(): void {
    if (!this.ctx || !this.qsbLfo) return;
    const band = BANDS[this.bandId];
    this.qsbLfo.frequency.setTargetAtTime(band.ionosphericQsb ? 0.25 : 0.02, this.ctx.currentTime, 0.1);
  }

  public addOrUpdateRemoteStream(
    peerId: string,
    stream: MediaStream,
    onFrequencyMatch: boolean,
    freqDeltaKhz: number
  ): void {
    if (!this.ctx || !this.rxBus) return;

    let entry = this.remoteNodes.get(peerId);
    if (!entry) {
      // Chromium requires a muted/detached <audio> element to keep WebRTC MediaStream active
      const audioEl = document.createElement('audio');
      audioEl.srcObject = stream;
      audioEl.muted = true;
      audioEl.play().catch(() => {});

      const source = this.ctx.createMediaStreamSource(stream);
      const detuneFilter = this.ctx.createBiquadFilter();
      detuneFilter.type = 'bandpass';
      detuneFilter.frequency.value = 1400;
      detuneFilter.Q.value = 0.7;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 256;

      source.connect(detuneFilter);
      detuneFilter.connect(gain);
      gain.connect(analyser);
      gain.connect(this.rxBus);

      entry = { source, gain, analyser, detuneFilter, audioEl };
      this.remoteNodes.set(peerId, entry);
    }

    const now = this.ctx.currentTime;
    if (!onFrequencyMatch || this.transmitting) {
      entry.gain.gain.setTargetAtTime(0, now, 0.03);
    } else {
      // Slight realistic frequency-offset attenuation inside ±2.5 kHz passband
      const proximity = Math.max(0.25, 1 - Math.abs(freqDeltaKhz) / 3.0);
      entry.gain.gain.setTargetAtTime(proximity * 1.45, now, 0.03);
      const centerShift = 1350 + freqDeltaKhz * 180;
      entry.detuneFilter.frequency.setTargetAtTime(
        Math.max(500, Math.min(2600, centerShift)),
        now,
        0.04
      );
    }
  }

  public removeRemoteStream(peerId: string): void {
    const entry = this.remoteNodes.get(peerId);
    if (!entry) return;
    try {
      entry.source.disconnect();
      entry.detuneFilter.disconnect();
      entry.gain.disconnect();
      entry.analyser.disconnect();
      entry.audioEl.srcObject = null;
    } catch {
      // ignore
    }
    this.remoteNodes.delete(peerId);
  }

  public getRemoteAudioLevels(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const [peerId, entry] of this.remoteNodes) {
      entry.analyser.getByteTimeDomainData(this.analyserData);
      let sum = 0;
      for (let i = 0; i < this.analyserData.length; i++) {
        const v = (this.analyserData[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / this.analyserData.length);
      result[peerId] = Math.min(1, rms * 4.5);
    }
    return result;
  }

  public getMicLevel(): number {
    if (!this.micAnalyser || !this.transmitting) return 0;
    this.micAnalyser.getByteTimeDomainData(this.analyserData);
    let sum = 0;
    for (let i = 0; i < this.analyserData.length; i++) {
      const v = (this.analyserData[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / this.analyserData.length) * 4.2);
  }

  /** Evaluates squelch gate and returns S-meter reading (0..1) */
  public tickMeterAndSquelch(activeOperatorsOnFreq: number, anyRemoteTx: boolean): number {
    if (!this.powered || !this.ctx || !this.squelchGate) return 0;

    if (this.transmitting) {
      const mic = this.getMicLevel();
      // RF carrier base + voice modulation swing
      return Math.min(1, 0.42 + mic * 0.56);
    }

    const levels = this.getRemoteAudioLevels();
    const maxRemote = Object.values(levels).reduce((a, b) => Math.max(a, b), 0);
    // Atmospheric noise floor fluctuates subtly
    const noiseFloor = 0.14 + Math.sin(this.ctx.currentTime * 1.9) * 0.03 + Math.random() * 0.04;
    const carrierPresence = anyRemoteTx ? 0.52 : activeOperatorsOnFreq > 0 ? 0.24 : 0;
    const totalSignal = Math.min(1, Math.max(noiseFloor, carrierPresence + maxRemote * 0.6));

    this.evaluateSquelch(totalSignal);
    return totalSignal;
  }

  private evaluateSquelch(signalStrength: number): void {
    if (!this.ctx || !this.squelchGate) return;
    // Squelch threshold maps 0..1 knob -> 0.0..0.65 signal gate
    const threshold = this.squelch * 0.65;
    const open = this.squelch <= 0.04 || signalStrength >= threshold;

    if (open !== this.squelchWasOpen) {
      this.squelchWasOpen = open;
      const target = open ? 1.0 : 0.0;
      const tau = open ? 0.012 : 0.065; // slightly slower squelch tail on close
      this.squelchGate.gain.setTargetAtTime(target, this.ctx.currentTime, tau);
    }
  }

  public playTuningTick(): void {
    if (!this.powered || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1150, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.018);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.022);
  }

  public playRelayClick(txOn: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(txOn ? 180 : 135, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.025);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  public playRogerBeep(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1850, now);
    osc.frequency.setValueAtTime(2220, now + 0.06);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    gain.gain.setValueAtTime(0.14, now + 0.11);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }
}
