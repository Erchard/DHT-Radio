import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mic, MicOff, Power, Radio, Scan, Volume2 } from 'lucide-react';
import { AnalogSMeter } from './components/AnalogSMeter';
import { ActiveCrtSpeaker, FalloutVideoCrt } from './components/FalloutVideoCrt';
import { PotKnob, VfoDial } from './components/RotaryControls';
import { NetworkModal, RustDesktopModal } from './components/UtilityModals';
import { VfdDisplay } from './components/VfdDisplay';
import { DecentralizedRadioMesh } from './lib/p2pRadio';
import { RadioAudioEngine } from './lib/radioAudioEngine';
import {
  BANDS,
  BAND_ORDER,
  BandId,
  DEFAULT_MEMORIES,
  generateDefaultCallsign,
  MemoryChannel,
  NetworkStats,
  RadioMode,
  RemoteOperator,
  STEP_OPTIONS_KHZ,
} from './lib/radioTypes';

const STORAGE_CALLSIGN = 'kv84_callsign_v1';
const STORAGE_MEMORIES = 'kv84_memories_v1';

function getOrCreateOperatorId(): string {
  const key = 'kv84_operator_id_session';
  const existing = sessionStorage.getItem(key);
  if (existing) return existing;
  const fresh =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  sessionStorage.setItem(key, fresh);
  return fresh;
}

export default function App() {
  const operatorIdRef = useRef<string>(getOrCreateOperatorId());
  const audioRef = useRef<RadioAudioEngine | null>(null);
  const meshRef = useRef<DecentralizedRadioMesh | null>(null);
  const meterLevelRef = useRef<number>(0);
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const remoteVideoStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const localVideoStreamRef = useRef<MediaStream | null>(null);

  const [powered, setPowered] = useState(false);
  const [bandId, setBandId] = useState<BandId>('20m');
  const [freqKhz, setFreqKhz] = useState<number>(BANDS['20m'].defaultKhz);
  const [mode, setMode] = useState<RadioMode>(BANDS['20m'].defaultMode);
  const [stepKhz, setStepKhz] = useState<number>(BANDS['20m'].defaultStepKhz);

  const [volume, setVolume] = useState<number>(0.72);
  const [squelch, setSquelch] = useState<number>(0.22);
  const [transmitting, setTransmitting] = useState(false);
  const [txLocked, setTxLocked] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [monitorEnabled, setMonitorEnabled] = useState(false);
  const [rogerEnabled, setRogerEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [videoVersion, setVideoVersion] = useState(0);
  const [memWriteArmed, setMemWriteArmed] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const [callsign, setCallsign] = useState<string>(() => {
    return localStorage.getItem(STORAGE_CALLSIGN) || generateDefaultCallsign();
  });

  const [memories, setMemories] = useState<MemoryChannel[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_MEMORIES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length === 4) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_MEMORIES;
  });

  const [operators, setOperators] = useState<RemoteOperator[]>([]);
  const [netStats, setNetStats] = useState<NetworkStats>({
    relaysTotal: 4,
    relaysConnected: 0,
    directPeers: 0,
    knownOperators: 0,
    localBridgeActive: false,
  });

  const [networkModalOpen, setNetworkModalOpen] = useState(false);
  const [rustModalOpen, setRustModalOpen] = useState(false);

  // Save callsign & memories
  useEffect(() => {
    localStorage.setItem(STORAGE_CALLSIGN, callsign);
  }, [callsign]);

  useEffect(() => {
    localStorage.setItem(STORAGE_MEMORIES, JSON.stringify(memories));
  }, [memories]);

  // Derived operators in current band & tuned frequency (±2.5 kHz passband)
  const operatorsInBand = useMemo(
    () => operators.filter((op) => op.bandId === bandId),
    [operators, bandId]
  );

  const operatorsOnFreq = useMemo(
    () =>
      operators.filter(
        (op) => op.bandId === bandId && Math.abs(op.freqKhz - freqKhz) <= 2.5
      ),
    [operators, bandId, freqKhz]
  );

  // Sync remote WebRTC streams to Audio DSP passband
  const syncStreamsToFrequency = useCallback(
    (ops: RemoteOperator[], currentBand: BandId, currentFreq: number) => {
      const audio = audioRef.current;
      const mesh = meshRef.current;
      if (!audio || !mesh) return;

      const activeKeys = new Set<string>();
      for (const op of ops) {
        const key = mesh.getStreamKeyForOperator(op);
        const stream = remoteStreamsRef.current.get(key) ?? mesh.getStreamForOperator(op);
        if (stream) {
          activeKeys.add(key);
          const match =
            op.bandId === currentBand && Math.abs(op.freqKhz - currentFreq) <= 2.5;
          const delta = op.freqKhz - currentFreq;
          audio.addOrUpdateRemoteStream(key, stream, match, delta);
        }
      }

      // Mute any orphan stream keys whose operator isn't currently matched
      for (const [key, stream] of remoteStreamsRef.current) {
        if (!activeKeys.has(key)) {
          audio.addOrUpdateRemoteStream(key, stream, false, 999);
        }
      }
    },
    []
  );

  useEffect(() => {
    syncStreamsToFrequency(operators, bandId, freqKhz);
  }, [operators, bandId, freqKhz, syncStreamsToFrequency]);

  // Active PTT speaker for Fallout CRT (strictly one active speaker, or null for last-frame/logo)
  const activeCrtSpeaker = useMemo<ActiveCrtSpeaker | null>(() => {
    void videoVersion;
    if (!powered) return null;

    if (transmitting) {
      return {
        id: operatorIdRef.current,
        callsign: callsign.trim() || 'UR5ANON',
        isLocal: true,
        freqKhz,
        freqDeltaKhz: 0,
        hasVideo: cameraEnabled && Boolean(localVideoStreamRef.current),
        stream: localVideoStreamRef.current,
      };
    }

    const remoteSpeaker = operatorsOnFreq.find((op) => op.transmitting);
    if (remoteSpeaker) {
      const mesh = meshRef.current;
      const key = mesh ? mesh.getStreamKeyForOperator(remoteSpeaker) : '';
      const vidStream =
        (key ? remoteVideoStreamsRef.current.get(key) : undefined) ??
        mesh?.getVideoStreamForOperator(remoteSpeaker) ??
        null;
      return {
        id: remoteSpeaker.operatorId,
        callsign: remoteSpeaker.callsign,
        isLocal: false,
        freqKhz: remoteSpeaker.freqKhz,
        freqDeltaKhz: remoteSpeaker.freqKhz - freqKhz,
        hasVideo: remoteSpeaker.videoEnabled && Boolean(vidStream),
        stream: vidStream,
      };
    }

    return null;
  }, [powered, transmitting, callsign, freqKhz, cameraEnabled, operatorsOnFreq, videoVersion]);

  // Update mesh beacon when radio state changes
  useEffect(() => {
    meshRef.current?.updateLocalState({
      callsign: callsign.trim() || 'UR5ANON',
      bandId,
      freqKhz,
      mode,
      transmitting,
      videoEnabled: cameraEnabled,
    });
  }, [callsign, bandId, freqKhz, mode, transmitting, cameraEnabled]);

  // Gate outbound camera video strictly by PTT so video only transmits when holding talk
  useEffect(() => {
    if (!localVideoStreamRef.current) return;
    localVideoStreamRef.current.getVideoTracks().forEach((track) => {
      track.enabled = transmitting && cameraEnabled;
    });
  }, [transmitting, cameraEnabled]);

  // Sync audio DSP parameters
  useEffect(() => {
    audioRef.current?.setBand(bandId);
  }, [bandId]);

  useEffect(() => {
    audioRef.current?.setMode(mode);
  }, [mode]);

  useEffect(() => {
    audioRef.current?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    audioRef.current?.setSquelch(squelch);
  }, [squelch]);

  useEffect(() => {
    audioRef.current?.setMonitor(monitorEnabled);
  }, [monitorEnabled]);

  // Power ON / OFF lifecycle
  const handleTogglePower = async () => {
    if (powered) {
      setScanning(false);
      setTxLocked(false);
      setTransmitting(false);
      if (localVideoStreamRef.current) {
        localVideoStreamRef.current.getTracks().forEach((t) => t.stop());
        localVideoStreamRef.current = null;
      }
      setCameraEnabled(false);
      setCameraError(null);
      meshRef.current?.stop();
      meshRef.current = null;
      await audioRef.current?.powerOff();
      audioRef.current = null;
      remoteStreamsRef.current.clear();
      remoteVideoStreamsRef.current.clear();
      setOperators([]);
      setPowered(false);
      return;
    }

    const audio = new RadioAudioEngine();
    audioRef.current = audio;
    await audio.powerOn();
    audio.setBand(bandId);
    audio.setMode(mode);
    audio.setVolume(volume);
    audio.setSquelch(squelch);
    audio.setMonitor(monitorEnabled);

    const mesh = new DecentralizedRadioMesh(
      operatorIdRef.current,
      {
        operatorId: operatorIdRef.current,
        callsign: callsign.trim() || 'UR5ANON',
        bandId,
        freqKhz,
        mode,
        transmitting: false,
        videoEnabled: false,
      },
      {
        onOperatorsChange: (ops) => setOperators(ops),
        onStreamChange: (peerKey, stream) => {
          if (stream) {
            remoteStreamsRef.current.set(peerKey, stream);
          } else {
            remoteStreamsRef.current.delete(peerKey);
            audioRef.current?.removeRemoteStream(peerKey);
          }
        },
        onVideoStreamChange: (peerKey, stream) => {
          if (stream) {
            remoteVideoStreamsRef.current.set(peerKey, stream);
          } else {
            remoteVideoStreamsRef.current.delete(peerKey);
          }
          setVideoVersion((v) => v + 1);
        },
        onStatsChange: (stats) => setNetStats(stats),
      }
    );
    meshRef.current = mesh;
    mesh.start(audio.getOutboundStream());
    setPowered(true);
    setMicError(null);
  };

  const handleToggleCamera = async () => {
    if (!powered) return;
    if (cameraEnabled) {
      if (localVideoStreamRef.current) {
        localVideoStreamRef.current.getTracks().forEach((t) => t.stop());
        localVideoStreamRef.current = null;
      }
      meshRef.current?.attachOutboundVideoStream(null);
      setCameraEnabled(false);
      setCameraError(null);
      setVideoVersion((v) => v + 1);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 320 },
          height: { ideal: 240 },
          frameRate: { ideal: 15, max: 20 },
        },
        audio: false,
      });
      localVideoStreamRef.current = stream;
      meshRef.current?.attachOutboundVideoStream(stream);
      setCameraEnabled(true);
      setCameraError(null);
      setVideoVersion((v) => v + 1);
    } catch {
      setCameraError('Немає доступу до камери. Дозвольте камеру у браузері.');
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (localVideoStreamRef.current) {
        localVideoStreamRef.current.getTracks().forEach((t) => t.stop());
        localVideoStreamRef.current = null;
      }
      meshRef.current?.stop();
      audioRef.current?.powerOff().catch(() => {});
    };
  }, []);

  // Live S-Meter & Squelch evaluation loop
  useEffect(() => {
    if (!powered) {
      meterLevelRef.current = 0;
      return;
    }
    let rafId = 0;
    const tick = () => {
      if (audioRef.current) {
        const anyRemoteTx = operatorsOnFreq.some((op) => op.transmitting);
        meterLevelRef.current = audioRef.current.tickMeterAndSquelch(
          operatorsOnFreq.length,
          anyRemoteTx
        );
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [powered, operatorsOnFreq]);

  // PTT start/stop with lazy microphone capture
  const startTx = useCallback(async () => {
    if (!powered || transmitting) return;
    setScanning(false);
    const audio = audioRef.current;
    if (!audio) return;

    const stream = await audio.ensureMicrophone();
    if (!stream) {
      setMicError('Немає доступу до мікрофона. Дозвольте мікрофон у браузері для передачі.');
      return;
    }
    setMicError(null);
    meshRef.current?.attachOutboundStream(stream);
    audio.setTransmitting(true, rogerEnabled);
    setTransmitting(true);
  }, [powered, transmitting, rogerEnabled]);

  const stopTx = useCallback(() => {
    if (!transmitting) return;
    audioRef.current?.setTransmitting(false, rogerEnabled);
    setTransmitting(false);
    setTxLocked(false);
  }, [transmitting, rogerEnabled]);

  // Spacebar PTT shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!powered) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (!txLocked) {
          startTx();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!txLocked) {
          stopTx();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [powered, txLocked, startTx, stopTx]);

  // Frequency tuning handler
  const stepFrequency = useCallback(
    (deltaSteps: number) => {
      if (!powered) return;
      setScanning(false);
      const band = BANDS[bandId];
      setFreqKhz((prev) => {
        let next = prev + deltaSteps * stepKhz;
        if (next > band.maxKhz) next = band.minKhz;
        if (next < band.minKhz) next = band.maxKhz;
        return Math.round(next * 10) / 10;
      });
      audioRef.current?.playTuningTick();
    },
    [powered, bandId, stepKhz]
  );

  // Band switching
  const selectBand = (nextBand: BandId) => {
    if (!powered) return;
    setScanning(false);
    const def = BANDS[nextBand];
    setBandId(nextBand);
    setFreqKhz(def.defaultKhz);
    setMode(def.defaultMode);
    setStepKhz(def.defaultStepKhz);
    audioRef.current?.playTuningTick();
  };

  // Automatic Band Scanner — sweeps until it finds a live peer frequency!
  useEffect(() => {
    if (!powered || !scanning) return;
    const timer = window.setInterval(() => {
      const band = BANDS[bandId];
      setFreqKhz((prev) => {
        const nextRaw = prev + stepKhz;
        const next = nextRaw > band.maxKhz ? band.minKhz : Math.round(nextRaw * 10) / 10;
        const found = operators.some(
          (op) => op.bandId === bandId && Math.abs(op.freqKhz - next) <= 2.5
        );
        if (found) {
          setScanning(false);
        }
        return next;
      });
    }, 160);
    return () => window.clearInterval(timer);
  }, [powered, scanning, bandId, stepKhz, operators]);

  const tuneToOperator = (op: RemoteOperator) => {
    if (!powered) return;
    setScanning(false);
    setBandId(op.bandId);
    setFreqKhz(op.freqKhz);
    setMode(op.mode);
    audioRef.current?.playTuningTick();
  };

  const handleMemoryPress = (slot: number) => {
    if (!powered) return;
    if (memWriteArmed) {
      setMemories((prev) =>
        prev.map((m) => (m.slot === slot ? { slot, bandId, freqKhz, mode } : m))
      );
      setMemWriteArmed(false);
      audioRef.current?.playTuningTick();
      return;
    }
    const target = memories.find((m) => m.slot === slot);
    if (target) {
      setScanning(false);
      setBandId(target.bandId);
      setFreqKhz(target.freqKhz);
      setMode(target.mode);
      audioRef.current?.playTuningTick();
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0d10] text-zinc-200 flex flex-col items-center justify-center p-3 sm:p-6">
      {/* Subtle Top Utility Bar (3-zone clean header) */}
      <header className="w-full max-w-7xl flex items-center justify-between gap-6 mb-3 px-1">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <Radio className="w-4 h-4 text-amber-400" />
          <span className="font-display font-bold tracking-wider text-sm text-zinc-100">
            КВ-84 DHT
          </span>
        </div>

        <nav className="flex items-center gap-5 text-xs font-medium text-zinc-400">
          <button
            type="button"
            onClick={() => setNetworkModalOpen(true)}
            className="hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            P2P Мережа ({powered ? netStats.directPeers : 0})
          </button>
          <button
            type="button"
            onClick={() => setRustModalOpen(true)}
            className="hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Rust Desktop (Win / Mac)
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="callsign-input" className="text-[11px] font-mono text-zinc-400 hidden sm:inline">
            ПОЗИВНИЙ:
          </label>
          <input
            id="callsign-input"
            type="text"
            maxLength={10}
            value={callsign}
            onChange={(e) => setCallsign(e.target.value.toUpperCase())}
            className="w-24 px-2 py-1 rounded bg-[#14171c] border border-[#2f3542] font-mono text-xs font-bold text-amber-300 text-center uppercase focus:outline-none focus:border-amber-400"
            title="Ваш радіоаматорський позивний"
          />
        </div>
      </header>

      {/* Main 1980s Transceiver Faceplate Chassis */}
      <main className="w-full max-w-7xl chassis-brushed rounded-xl border border-[#323846] shadow-[0_24px_70px_rgba(0,0,0,0.85)] relative p-4 sm:p-6">
        {/* Corner Rack Machine Screws */}
        {[
          'top-2.5 left-2.5',
          'top-2.5 right-2.5',
          'bottom-2.5 left-2.5',
          'bottom-2.5 right-2.5',
        ].map((pos) => (
          <div
            key={pos}
            aria-hidden="true"
            className={`absolute ${pos} w-3 h-3 rounded-full bg-[#12151a] border border-[#3a404e] flex items-center justify-center opacity-70`}
          >
            <div className="w-2 h-px bg-[#4a5263] rotate-45" />
          </div>
        ))}

        {/* Model Silkscreen Header Line */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2c313c] pb-3 mb-5 px-2">
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-base sm:text-lg font-bold tracking-[0.14em] text-zinc-100">
              КВ-84 ТРАНСИВЕР
            </h1>
            <span className="font-mono text-[11px] text-zinc-400">
              HF/VHF WEBRTC-DHT · ALL MODE
            </span>
          </div>
          <div className="font-mono text-[11px] text-zinc-400 tabular-nums">
            {powered
              ? `РЕЛЕЇ: ${netStats.relaysConnected}/${netStats.relaysTotal} · ПІРИ: ${netStats.directPeers}`
              : 'STANDBY'}
          </div>
        </div>

        {/* Two-Column Hardware Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* LEFT SECTION: Power, Analog S-Meter, AF/SQL Knobs, PTT Handset */}
          <section className="lg:col-span-4 flex flex-col justify-between gap-5 bg-[#13161b]/70 rounded-lg border border-[#2a2f3a] p-4">
            {/* Power + Analog S-Meter */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleTogglePower}
                  className={`keycap-btn flex items-center gap-2 px-4 py-2 rounded font-display text-xs font-bold tracking-wider cursor-pointer transition-colors whitespace-nowrap ${
                    powered
                      ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-500/50'
                      : 'bg-[#252a34] text-zinc-300 border border-[#3a4150] hover:bg-[#2d3340]'
                  }`}
                >
                  <Power className="w-4 h-4" />
                  {powered ? 'POWER ON' : 'POWER OFF'}
                </button>

                <span className="font-mono text-[11px] text-zinc-400">
                  {powered ? '13.8V DC' : '0.0V'}
                </span>
              </div>

              <AnalogSMeter
                powered={powered}
                transmitting={transmitting}
                levelRef={meterLevelRef}
              />
            </div>

            {/* Volume & Squelch Potentiometers */}
            <div className="flex items-center justify-around py-2 border-y border-[#242933]">
              <PotKnob
                label="AF GAIN"
                value={volume}
                powered={powered}
                onChange={setVolume}
              />
              <PotKnob
                label="SQUELCH"
                value={squelch}
                powered={powered}
                onChange={setSquelch}
              />
            </div>

            {/* PTT & Voice Utility Switches */}
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!powered}
                  onClick={() => setMonitorEnabled((v) => !v)}
                  className={`keycap-btn py-2 px-2 rounded font-mono text-[11px] font-semibold border cursor-pointer disabled:opacity-40 whitespace-nowrap flex items-center justify-center gap-1 ${
                    monitorEnabled && powered
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                      : 'bg-[#20242c] text-zinc-300 border-[#333946] hover:bg-[#282d37]'
                  }`}
                  title="Прослуховування власного сигналу передачі"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  MONI
                </button>
                <button
                  type="button"
                  disabled={!powered}
                  onClick={() => setRogerEnabled((v) => !v)}
                  className={`keycap-btn py-2 px-2 rounded font-mono text-[11px] font-semibold border cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                    rogerEnabled && powered
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-[#20242c] text-zinc-300 border-[#333946] hover:bg-[#282d37]'
                  }`}
                  title="Тональний сигнал завершення передачі (Roger Beep)"
                >
                  ROGER
                </button>
                <button
                  type="button"
                  disabled={!powered}
                  onClick={() => {
                    if (txLocked) {
                      setTxLocked(false);
                      stopTx();
                    } else {
                      setTxLocked(true);
                      startTx();
                    }
                  }}
                  className={`keycap-btn py-2 px-2 rounded font-mono text-[11px] font-semibold border cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                    txLocked && powered
                      ? 'bg-red-500/25 text-red-300 border-red-500/50'
                      : 'bg-[#20242c] text-zinc-300 border-[#333946] hover:bg-[#282d37]'
                  }`}
                  title="Фіксація режиму передачі без утримання кнопки"
                >
                  TX LOCK
                </button>
              </div>

              {/* Heavy Physical PTT Key */}
              <button
                type="button"
                disabled={!powered}
                onPointerDown={() => {
                  if (!txLocked) startTx();
                }}
                onPointerUp={() => {
                  if (!txLocked) stopTx();
                }}
                onPointerLeave={() => {
                  if (!txLocked && transmitting) stopTx();
                }}
                onPointerCancel={() => {
                  if (!txLocked && transmitting) stopTx();
                }}
                className={`keycap-btn w-full py-4 px-4 rounded-md font-display font-bold tracking-wider text-sm border flex items-center justify-center gap-2.5 transition-colors select-none cursor-pointer disabled:opacity-40 ${
                  transmitting
                    ? 'bg-red-700 text-white border-red-400 shadow-[0_0_24px_rgba(239,68,68,0.45)] keycap-btn-pressed'
                    : 'bg-[#272c36] hover:bg-[#313845] text-zinc-100 border-[#3e4554]'
                }`}
              >
                {transmitting ? (
                  <>
                    <Mic className="w-5 h-5" />
                    В ЕФІРІ · ПЕРЕДАЧА (PTT)
                  </>
                ) : (
                  <>
                    <MicOff className="w-5 h-5 text-zinc-400" />
                    ТРИМАТИ ДЛЯ РОЗМОВИ (SPACE)
                  </>
                )}
              </button>

              {micError && (
                <div className="text-[11px] font-mono text-red-300 bg-red-950/50 border border-red-500/30 rounded px-2.5 py-1.5">
                  {micError}
                </div>
              )}
            </div>
          </section>

          {/* RIGHT SECTION: VFD Display + Fallout CRT Screen + VFO Dial & Matrix */}
          <section className="lg:col-span-8 flex flex-col justify-between gap-5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
              <div className="md:col-span-7 flex flex-col">
                <VfdDisplay
                  powered={powered}
                  bandId={bandId}
                  freqKhz={freqKhz}
                  mode={mode}
                  stepKhz={stepKhz}
                  transmitting={transmitting}
                  scanning={scanning}
                  monitorEnabled={monitorEnabled}
                  rogerEnabled={rogerEnabled}
                  squelch={squelch}
                  operatorsInBand={operatorsInBand}
                  operatorsOnFreq={operatorsOnFreq}
                  onTuneToOperator={tuneToOperator}
                />
              </div>

              <div className="md:col-span-5 flex flex-col">
                <FalloutVideoCrt
                  powered={powered}
                  freqKhz={freqKhz}
                  cameraEnabled={cameraEnabled}
                  cameraError={cameraError}
                  onToggleCamera={handleToggleCamera}
                  activeSpeaker={activeCrtSpeaker}
                  meterLevelRef={meterLevelRef}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center bg-[#13161b]/70 rounded-lg border border-[#2a2f3a] p-4">
              {/* Main Weighted VFO Tuning Dial */}
              <div className="md:col-span-5 flex justify-center">
                <VfoDial
                  powered={powered}
                  freqKhz={freqKhz}
                  stepKhz={stepKhz}
                  onStep={stepFrequency}
                />
              </div>

              {/* Band, Mode, Step, Scan, Memory Pushbuttons */}
              <div className="md:col-span-7 flex flex-col gap-3.5">
                {/* BAND Row */}
                <div>
                  <div className="font-display text-[11px] font-semibold tracking-wider text-zinc-400 mb-1.5">
                    ДІАПАЗОН (BAND)
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {BAND_ORDER.map((id) => {
                      const active = bandId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={!powered}
                          onClick={() => selectBand(id)}
                          className={`keycap-btn py-2 px-2 rounded font-mono text-xs font-bold border cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                            active && powered
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/60'
                              : 'bg-[#20242c] text-zinc-300 border-[#333946] hover:bg-[#282d37]'
                          }`}
                        >
                          {BANDS[id].shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* MODE Row */}
                <div>
                  <div className="font-display text-[11px] font-semibold tracking-wider text-zinc-400 mb-1.5">
                    МОДУЛЯЦІЯ (MODE)
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {(['USB', 'LSB', 'AM', 'FM'] as RadioMode[]).map((m) => {
                      const active = mode === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          disabled={!powered}
                          onClick={() => setMode(m)}
                          className={`keycap-btn py-2 px-2 rounded font-mono text-xs font-bold border cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                            active && powered
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                              : 'bg-[#20242c] text-zinc-300 border-[#333946] hover:bg-[#282d37]'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* STEP & SCAN Row */}
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="flex-1 min-w-[180px]">
                    <div className="font-display text-[11px] font-semibold tracking-wider text-zinc-400 mb-1.5">
                      КРОК (STEP кГц)
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {STEP_OPTIONS_KHZ.map((s) => (
                        <button
                          key={s}
                          type="button"
                          disabled={!powered}
                          onClick={() => setStepKhz(s)}
                          className={`keycap-btn py-1.5 rounded font-mono text-[11px] font-semibold border cursor-pointer disabled:opacity-40 tabular-nums whitespace-nowrap ${
                            stepKhz === s && powered
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                              : 'bg-[#20242c] text-zinc-300 border-[#333946] hover:bg-[#282d37]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!powered}
                    onClick={() => setScanning((v) => !v)}
                    className={`keycap-btn px-3.5 py-2 rounded font-mono text-xs font-bold border flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                      scanning && powered
                        ? 'bg-amber-500 text-zinc-950 border-amber-300'
                        : 'bg-[#20242c] text-zinc-200 border-[#333946] hover:bg-[#282d37]'
                    }`}
                  >
                    <Scan className="w-3.5 h-3.5" />
                    {scanning ? 'СТОП' : 'SCAN'}
                  </button>
                </div>

                {/* MEMORY Channels */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-display text-[11px] font-semibold tracking-wider text-zinc-400">
                      КАНАЛИ ПАМ’ЯТІ (MEMORY)
                    </span>
                    {memWriteArmed && (
                      <span className="font-mono text-[10px] text-amber-300">
                        Оберіть M1–M4 для запису
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    <button
                      type="button"
                      disabled={!powered}
                      onClick={() => setMemWriteArmed((v) => !v)}
                      className={`keycap-btn py-1.5 px-2 rounded font-mono text-[11px] font-bold border cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                        memWriteArmed && powered
                          ? 'bg-red-500/25 text-red-300 border-red-500/50'
                          : 'bg-[#20242c] text-zinc-300 border-[#333946] hover:bg-[#282d37]'
                      }`}
                    >
                      MEM
                    </button>
                    {memories.map((m) => (
                      <button
                        key={m.slot}
                        type="button"
                        disabled={!powered}
                        onClick={() => handleMemoryPress(m.slot)}
                        title={`${(m.freqKhz / 1000).toFixed(3)} MHz (${m.mode})`}
                        className="keycap-btn py-1.5 px-2 rounded bg-[#20242c] hover:bg-[#282d37] text-zinc-200 border border-[#333946] font-mono text-[11px] font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        M{m.slot}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      <NetworkModal
        open={networkModalOpen}
        onClose={() => setNetworkModalOpen(false)}
        powered={powered}
        stats={netStats}
        operators={operators}
        onCreateOffer={async () => {
          if (!meshRef.current) throw new Error('Станція вимкнена.');
          const res = await meshRef.current.createManualOffer();
          return res.code;
        }}
        onAcceptOffer={async (code) => {
          if (!meshRef.current) throw new Error('Станція вимкнена.');
          return meshRef.current.acceptManualOfferAndCreateAnswer(code);
        }}
        onAcceptAnswer={async (code) => {
          if (!meshRef.current) throw new Error('Станція вимкнена.');
          await meshRef.current.acceptManualAnswer(code);
        }}
        onTuneToOperator={tuneToOperator}
      />

      <RustDesktopModal
        open={rustModalOpen}
        onClose={() => setRustModalOpen(false)}
      />
    </div>
  );
}
