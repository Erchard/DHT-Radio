import React, { useEffect, useRef, useState } from 'react';
import { Video, VideoOff } from 'lucide-react';

export interface ActiveCrtSpeaker {
  id: string;
  callsign: string;
  isLocal: boolean;
  freqKhz: number;
  freqDeltaKhz: number;
  hasVideo: boolean;
  stream: MediaStream | null;
}

type InterferenceMode = 'low' | 'med' | 'high';

interface FalloutVideoCrtProps {
  powered: boolean;
  freqKhz: number;
  cameraEnabled: boolean;
  cameraError: string | null;
  onToggleCamera: () => void;
  activeSpeaker: ActiveCrtSpeaker | null;
  meterLevelRef: React.MutableRefObject<number>;
}

export const FalloutVideoCrt: React.FC<FalloutVideoCrtProps> = ({
  powered,
  freqKhz,
  cameraEnabled,
  cameraError,
  onToggleCamera,
  activeSpeaker,
  meterLevelRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastFrameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastFrameMetaRef = useRef<{ callsign: string; freqKhz: number } | null>(null);
  const [lastFrameMeta, setLastFrameMeta] = useState<{
    callsign: string;
    freqKhz: number;
  } | null>(null);
  const [interference, setInterference] = useState<InterferenceMode>('med');

  // Attach active speaker's video stream to hidden <video> element
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (powered && activeSpeaker?.hasVideo && activeSpeaker.stream) {
      if (videoEl.srcObject !== activeSpeaker.stream) {
        videoEl.srcObject = activeSpeaker.stream;
      }
      videoEl.play().catch(() => {});
    } else {
      if (videoEl.srcObject) {
        videoEl.srcObject = null;
      }
    }
  }, [powered, activeSpeaker]);

  // Clear last frame when radio is powered off
  useEffect(() => {
    if (!powered) {
      lastFrameCanvasRef.current = null;
      lastFrameMetaRef.current = null;
      setLastFrameMeta(null);
    }
  }, [powered]);

  // Real-time 30fps Fallout monochrome green CRT renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return;

    const W = 320;
    const H = 240;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;

    // Offscreen grain buffer for fast static snow
    const noiseCanvas = document.createElement('canvas');
    noiseCanvas.width = 160;
    noiseCanvas.height = 120;
    const noiseCtx = noiseCanvas.getContext('2d');

    let rafId = 0;
    let lastDraw = 0;

    const renderFrame = (ts: number) => {
      rafId = requestAnimationFrame(renderFrame);
      if (ts - lastDraw < 33) return; // ~30fps authentic CRT refresh
      lastDraw = ts;

      // Clear deep phosphor black
      ctx.fillStyle = '#020703';
      ctx.fillRect(0, 0, W, H);

      if (!powered) {
        return;
      }

      const baseNoise =
        interference === 'low' ? 0.14 : interference === 'med' ? 0.28 : 0.48;
      const detuneFactor = activeSpeaker
        ? Math.min(1, Math.abs(activeSpeaker.freqDeltaKhz) / 2.5)
        : 0.25;
      const noiseIntensity = Math.min(0.85, baseNoise + detuneFactor * 0.45);

      const videoEl = videoRef.current;
      const hasLiveVideoFrame =
        Boolean(activeSpeaker?.hasVideo) &&
        Boolean(videoEl) &&
        (videoEl?.readyState ?? 0) >= 2 &&
        (videoEl?.videoWidth ?? 0) > 0;

      // 1. PRIMARY IMAGE LAYER
      if (hasLiveVideoFrame && videoEl) {
        // Draw live WebRTC video converted to high-contrast Fallout monochrome green
        ctx.save();

        // Occasional horizontal sync jitter proportional to interference
        const tearShift =
          Math.random() < noiseIntensity * 0.45 ? (Math.random() - 0.5) * 14 : 0;

        ctx.filter = 'grayscale(1) contrast(1.65) brightness(0.92)';
        ctx.drawImage(videoEl, tearShift, 0, W, H);
        ctx.filter = 'none';

        // Tint monochrome luminance strictly to Fallout phosphor green
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = '#24ff68';
        ctx.fillRect(0, 0, W, H);

        // Subtle phosphor bloom lift
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = 'rgba(18, 120, 46, 0.14)';
        ctx.fillRect(0, 0, W, H);
        ctx.restore();

        // Snapshot into lastFrameCanvasRef for freeze-frame when PTT is released
        if (!lastFrameCanvasRef.current) {
          lastFrameCanvasRef.current = document.createElement('canvas');
          lastFrameCanvasRef.current.width = W;
          lastFrameCanvasRef.current.height = H;
        }
        const lfCtx = lastFrameCanvasRef.current.getContext('2d');
        if (lfCtx) {
          lfCtx.filter = 'grayscale(1) contrast(1.55) brightness(0.85)';
          lfCtx.drawImage(videoEl, 0, 0, W, H);
          lfCtx.filter = 'none';
          lfCtx.globalCompositeOperation = 'multiply';
          lfCtx.fillStyle = '#1fe05b';
          lfCtx.fillRect(0, 0, W, H);
          lfCtx.globalCompositeOperation = 'source-over';
        }
        if (
          activeSpeaker &&
          (!lastFrameMetaRef.current ||
            lastFrameMetaRef.current.callsign !== activeSpeaker.callsign ||
            lastFrameMetaRef.current.freqKhz !== activeSpeaker.freqKhz)
        ) {
          const nextMeta = {
            callsign: activeSpeaker.callsign,
            freqKhz: activeSpeaker.freqKhz,
          };
          lastFrameMetaRef.current = nextMeta;
          setLastFrameMeta(nextMeta);
        }
      } else if (activeSpeaker) {
        // Active speaker pressing PTT without camera -> Voice Carrier / Oscilloscope CRT view
        drawVoiceOnlySpeakerCrt(ctx, W, H, activeSpeaker.callsign, ts, meterLevelRef.current);
      } else if (lastFrameCanvasRef.current) {
        // Nobody pressing PTT -> show frozen Last Frame with dim phosphor decay
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.drawImage(lastFrameCanvasRef.current, 0, 0, W, H);
        ctx.restore();
      } else {
        // Nobody pressing PTT & no previous frame -> Fallout-style CRT station emblem
        drawStandbyEmblemCrt(ctx, W, H, ts);
      }

      // 2. ANALOG HORIZONTAL LINE TEARING GLITCHES
      const tearCount = Math.floor(noiseIntensity * 6);
      for (let i = 0; i < tearCount; i++) {
        if (Math.random() < 0.65) {
          const sy = Math.floor(Math.random() * H);
          const sh = 2 + Math.floor(Math.random() * 7);
          const dx = (Math.random() - 0.5) * (10 + noiseIntensity * 22);
          ctx.drawImage(canvas, 0, sy, W, sh, dx, sy, W, sh);
        }
      }

      // 3. PHOSPHOR STATIC SNOW GRAIN
      if (noiseCtx) {
        const img = noiseCtx.createImageData(160, 120);
        const buf = img.data;
        const density = 0.14 + noiseIntensity * 0.45;
        for (let i = 0; i < buf.length; i += 4) {
          if (Math.random() < density) {
            const v = 60 + Math.floor(Math.random() * 195);
            buf[i] = Math.floor(v * 0.1);
            buf[i + 1] = v;
            buf[i + 2] = Math.floor(v * 0.35);
            buf[i + 3] = Math.floor(35 + noiseIntensity * 95);
          }
        }
        noiseCtx.putImageData(img, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(noiseCanvas, 0, 0, W, H);
        ctx.restore();
      }

      // 4. ROLLING 60Hz AC SYNC HUM BAR
      const barY = ((ts * 0.065) % (H + 60)) - 45;
      const barGrad = ctx.createLinearGradient(0, barY, 0, barY + 42);
      barGrad.addColorStop(0, 'rgba(30, 255, 100, 0)');
      barGrad.addColorStop(0.5, `rgba(41, 255, 107, ${0.08 + noiseIntensity * 0.12})`);
      barGrad.addColorStop(1, 'rgba(30, 255, 100, 0)');
      ctx.fillStyle = barGrad;
      ctx.fillRect(0, barY, W, 42);

      // 5. CRT RASTER SCANLINES & VIGNETTE
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      for (let y = 0; y < H; y += 3) {
        ctx.fillRect(0, y, W, 1);
      }

      const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.25, W / 2, H / 2, W * 0.72);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(0.75, 'rgba(0, 8, 3, 0.32)');
      vig.addColorStop(1, 'rgba(0, 4, 2, 0.86)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [powered, activeSpeaker, interference, meterLevelRef]);

  const statusText = !powered
    ? 'CRT OFF'
    : activeSpeaker
    ? activeSpeaker.isLocal
      ? `TX · ${activeSpeaker.callsign}`
      : `RX · ${activeSpeaker.callsign}`
    : lastFrameMeta
    ? `ОСТ. КАДР · ${lastFrameMeta.callsign}`
    : 'РЕЖИМ ОЧІКУВАННЯ';

  return (
    <div className="flex flex-col gap-2.5 h-full">
      {/* Recessed Fallout Monochrome Green CRT Monitor Bezel */}
      <div
        className="relative flex-1 min-h-[218px] rounded-xl border-2 border-[#2a312c] p-2 overflow-hidden flex flex-col justify-between"
        style={{
          background: 'linear-gradient(180deg, #161c17 0%, #0d120e 100%)',
          boxShadow:
            'inset 0 4px 14px rgba(0,0,0,0.92), 0 2px 6px rgba(0,0,0,0.65)',
        }}
      >
        {/* Hidden video element feeding WebRTC frames into CRT canvas */}
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          className="hidden"
        />

        {/* Curved Glass Phosphor Canvas */}
        <div className="relative flex-1 rounded-lg overflow-hidden border border-[#193b23] bg-[#020703]">
          <canvas
            ref={canvasRef}
            className="w-full h-full object-cover block"
            aria-label="Монохромний зелений CRT-екран відеозв'язку"
          />

          {/* Glass reflection glare */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 25% 18%, rgba(160, 255, 190, 0.08) 0%, transparent 52%)',
            }}
          />

          {/* Phosphor CRT OSD Overlay */}
          {powered ? (
            <>
              <div className="pointer-events-none absolute top-2 left-2.5 right-2.5 flex items-center justify-between font-mono text-[10px] tracking-wider text-[#4dff88] drop-shadow-[0_0_5px_rgba(41,255,107,0.75)]">
                <span>PIP-CRT · {(freqKhz / 1000).toFixed(3)}</span>
                <span className="font-bold">
                  {activeSpeaker ? '● LIVE' : lastFrameMeta ? '❚❚ HOLD' : 'STANDBY'}
                </span>
              </div>

              <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between font-mono text-[10px] text-[#39ff7a] drop-shadow-[0_0_5px_rgba(41,255,107,0.7)]">
                <span className="truncate font-bold">{statusText}</span>
                <span className="shrink-0 ml-2">
                  {cameraEnabled ? 'CAM ON' : 'CAM OFF'}
                </span>
              </div>
            </>
          ) : (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-[11px] tracking-widest text-zinc-700">
              CRT STANDBY
            </div>
          )}
        </div>
      </div>

      {/* Tactile Video Controls Row (Zero Dummy Buttons) */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!powered}
          onClick={onToggleCamera}
          className={`keycap-btn flex-1 py-1.5 px-2.5 rounded font-mono text-[11px] font-bold border flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap ${
            cameraEnabled && powered
              ? 'bg-emerald-950/90 text-[#39ff7a] border-[#29ff6b]/60 shadow-[0_0_12px_rgba(41,255,107,0.2)]'
              : 'bg-[#20242c] text-zinc-300 border-[#333946] hover:bg-[#282d37]'
          }`}
          title="Увімкнути або вимкнути вашу веб-камеру для передачі під час PTT"
        >
          {cameraEnabled && powered ? (
            <>
              <Video className="w-3.5 h-3.5" />
              КАМЕРА ON
            </>
          ) : (
            <>
              <VideoOff className="w-3.5 h-3.5 text-zinc-400" />
              КАМЕРА OFF
            </>
          )}
        </button>

        {/* Real CRT Interference Level Selector */}
        <div
          className="flex items-center rounded border border-[#333946] bg-[#181b22] p-0.5 shrink-0"
          title="Рівень аналогових перешкод CRT-екрана"
        >
          {(['low', 'med', 'high'] as InterferenceMode[]).map((lvl) => (
            <button
              key={lvl}
              type="button"
              disabled={!powered}
              onClick={() => setInterference(lvl)}
              className={`px-2 py-1 rounded-sm font-mono text-[10px] font-bold uppercase cursor-pointer disabled:opacity-40 ${
                interference === lvl && powered
                  ? 'bg-[#12381e] text-[#39ff7a]'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {lvl === 'low' ? 'Ш1' : lvl === 'med' ? 'Ш2' : 'Ш3'}
            </button>
          ))}
        </div>
      </div>

      {cameraError && (
        <div className="text-[10px] font-mono text-red-300 bg-red-950/50 border border-red-500/30 rounded px-2 py-1">
          {cameraError}
        </div>
      )}
    </div>
  );
};

/** Draws a Fallout-style monochrome green Vault/Radio standby emblem */
function drawStandbyEmblemCrt(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  ts: number
): void {
  const cx = W / 2;
  const cy = H / 2 - 4;
  const pulse = 0.78 + Math.sin(ts * 0.003) * 0.22;

  ctx.save();
  ctx.strokeStyle = `rgba(41, 255, 107, ${0.42 * pulse})`;
  ctx.fillStyle = `rgba(41, 255, 107, ${0.75 * pulse})`;
  ctx.lineWidth = 1.5;

  // Outer radar ring & crosshairs
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.stroke();

  // Cog-like Vault teeth around outer ring
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12 + ts * 0.00025;
    const x1 = cx + Math.cos(a) * 56;
    const y1 = cy + Math.sin(a) * 56;
    const x2 = cx + Math.cos(a) * 63;
    const y2 = cy + Math.sin(a) * 63;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Radio trefoil / radiation-antenna core
  for (let i = 0; i < 3; i++) {
    const startAngle = (i * Math.PI * 2) / 3 - Math.PI / 2 - 0.38;
    const endAngle = startAngle + 0.76;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 32, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = `rgba(41, 255, 107, ${0.22 * pulse})`;
    ctx.fill();
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(cx, cy, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#020703';
  ctx.fill();
  ctx.stroke();

  ctx.font = 'bold 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(57, 255, 122, ${0.88 * pulse})`;
  ctx.fillText('КВ-84 · DHT-LINK', cx, cy + 80);

  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(41, 255, 107, 0.58)';
  ctx.fillText('НАТИСНІТЬ PTT ДЛЯ ВИХОДУ В ЕФІР', cx, cy + 96);
  ctx.restore();
}

/** Draws Fallout monochrome green voice-only CRT view when speaker has no camera */
function drawVoiceOnlySpeakerCrt(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  callsign: string,
  ts: number,
  level: number
): void {
  const cx = W / 2;
  const cy = H / 2 - 8;

  ctx.save();
  ctx.strokeStyle = '#39ff7a';
  ctx.fillStyle = '#39ff7a';
  ctx.lineWidth = 2;

  // Pulsing target box
  ctx.strokeRect(cx - 88, cy - 48, 176, 92);

  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(callsign, cx, cy - 12);

  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(57, 255, 122, 0.75)';
  ctx.fillText('АУДІО-ТРАНСЛЯЦІЯ (БЕЗ КАМЕРИ)', cx, cy + 8);

  // Live CRT phosphor oscilloscope trace
  ctx.beginPath();
  const amp = 6 + Math.max(0.15, level) * 18;
  for (let x = cx - 72; x <= cx + 72; x += 3) {
    const norm = (x - (cx - 72)) / 144;
    const env = Math.sin(norm * Math.PI);
    const y =
      cy +
      28 +
      Math.sin(norm * 24 + ts * 0.02) * amp * env * (0.6 + Math.random() * 0.5);
    if (x === cx - 72) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#4dff88';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.restore();
}
