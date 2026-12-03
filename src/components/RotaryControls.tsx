import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface VfoDialProps {
  powered: boolean;
  freqKhz: number;
  stepKhz: number;
  onStep: (deltaSteps: number) => void;
}

export const VfoDial: React.FC<VfoDialProps> = ({
  powered,
  freqKhz,
  stepKhz,
  onStep,
}) => {
  const dialRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const lastAngleRef = useRef<number | null>(null);
  const accumDegRef = useRef(0);
  const [rotationDeg, setRotationDeg] = useState(0);

  const getPointerAngle = (clientX: number, clientY: number): number => {
    const rect = dialRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!powered) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    lastAngleRef.current = getPointerAngle(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!powered || !draggingRef.current || lastAngleRef.current === null) return;
    const angle = getPointerAngle(e.clientX, e.clientY);
    let delta = angle - lastAngleRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    lastAngleRef.current = angle;

    setRotationDeg((prev) => prev + delta);
    accumDegRef.current += delta;

    // 14 degrees of rotation per tuning detent step
    const degPerStep = 14;
    if (Math.abs(accumDegRef.current) >= degPerStep) {
      const steps = Math.trunc(accumDegRef.current / degPerStep);
      accumDegRef.current -= steps * degPerStep;
      onStep(steps);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    lastAngleRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!powered) return;
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    setRotationDeg((prev) => prev + dir * 14);
    onStep(dir);
  };

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <div className="relative flex items-center justify-center">
        {/* Outer precision scale ring */}
        <div
          className="relative w-44 h-44 sm:w-48 sm:h-48 rounded-full flex items-center justify-center border border-[#323744]"
          style={{
            background: 'radial-gradient(circle, #101216 58%, #1e222a 100%)',
            boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.85)',
          }}
        >
          {/* Tick marks around bezel */}
          <svg
            viewBox="0 0 200 200"
            className="pointer-events-none absolute inset-0 w-full h-full"
            aria-hidden="true"
          >
            {Array.from({ length: 36 }).map((_, idx) => {
              const deg = idx * 10;
              const rad = (deg * Math.PI) / 180;
              const inner = idx % 3 === 0 ? 87 : 91;
              const outer = 97;
              return (
                <line
                  key={deg}
                  x1={100 + Math.cos(rad) * inner}
                  y1={100 + Math.sin(rad) * inner}
                  x2={100 + Math.cos(rad) * outer}
                  y2={100 + Math.sin(rad) * outer}
                  stroke={idx % 3 === 0 ? '#9ca3af' : '#4b5563'}
                  strokeWidth={idx % 3 === 0 ? '1.5' : '1'}
                />
              );
            })}
          </svg>

          {/* Heavy knurled VFO flywheel */}
          <div
            ref={dialRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            role="slider"
            tabIndex={0}
            aria-label="Головний верньєр налаштування частоти"
            aria-valuenow={freqKhz}
            onKeyDown={(e) => {
              if (!powered) return;
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault();
                setRotationDeg((prev) => prev + 14);
                onStep(1);
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault();
                setRotationDeg((prev) => prev - 14);
                onStep(-1);
              }
            }}
            className={`relative w-36 h-36 sm:w-40 sm:h-40 rounded-full dial-knurl flex items-center justify-center transition-transform duration-75 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              powered ? 'cursor-grab active:cursor-grabbing' : 'cursor-not-allowed opacity-75'
            }`}
            style={{
              transform: `rotate(${rotationDeg}deg)`,
            }}
          >
            {/* Inner brushed metallic cap */}
            <div
              className="w-28 h-28 sm:w-32 sm:h-32 rounded-full border border-[#4a5160] flex items-center justify-center relative"
              style={{
                background:
                  'radial-gradient(circle at 35% 30%, #3d4350 0%, #22262e 55%, #16191f 100%)',
                boxShadow: 'inset 0 2px 6px rgba(255,255,255,0.12), inset 0 -4px 10px rgba(0,0,0,0.7)',
              }}
            >
              {/* Finger dimple for fast spinning like classic Icom/Kenwood */}
              <div
                className="absolute top-3.5 w-6 h-6 rounded-full border border-[#12151a]"
                style={{
                  background:
                    'radial-gradient(circle at 60% 65%, #343a46 0%, #171a20 75%, #0d0f13 100%)',
                  boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.9), 0 1px 0 rgba(255,255,255,0.12)',
                }}
              />
              {/* Center hub */}
              <div className="w-6 h-6 rounded-full bg-[#1a1d24] border border-[#373d4a]" />
            </div>
          </div>
        </div>
      </div>

      {/* Precision +/- step buttons under dial */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!powered}
          onClick={() => {
            setRotationDeg((p) => p - 14);
            onStep(-1);
          }}
          className="keycap-btn px-3 py-1.5 rounded bg-[#22262f] hover:bg-[#2c313c] text-zinc-200 border border-[#363c48] text-xs font-mono flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          -{stepKhz} кГц
        </button>
        <span className="font-display text-[11px] tracking-wider text-zinc-400 px-1 whitespace-nowrap">
          VFO DIAL
        </span>
        <button
          type="button"
          disabled={!powered}
          onClick={() => {
            setRotationDeg((p) => p + 14);
            onStep(1);
          }}
          className="keycap-btn px-3 py-1.5 rounded bg-[#22262f] hover:bg-[#2c313c] text-zinc-200 border border-[#363c48] text-xs font-mono flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap"
        >
          +{stepKhz} кГц
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

interface PotKnobProps {
  label: string;
  value: number; // 0..1
  powered: boolean;
  onChange: (next: number) => void;
}

export const PotKnob: React.FC<PotKnobProps> = ({
  label,
  value,
  powered,
  onChange,
}) => {
  const startYRef = useRef<number | null>(null);
  const startValRef = useRef(value);

  // Maps 0..1 -> -135deg .. +135deg
  const angle = -135 + value * 270;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY;
    startValRef.current = value;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const dy = startYRef.current - e.clientY;
    const next = Math.max(0, Math.min(1, startValRef.current + dy / 120));
    onChange(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    startYRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    onChange(Math.max(0, Math.min(1, value + delta)));
  };

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <div className="relative w-14 h-14 flex items-center justify-center">
        {/* Potentiometer scale dots */}
        <svg viewBox="0 0 64 64" className="pointer-events-none absolute inset-0 w-full h-full">
          {Array.from({ length: 11 }).map((_, idx) => {
            const deg = -135 + idx * 27 - 90;
            const rad = (deg * Math.PI) / 180;
            const x = 32 + Math.cos(rad) * 28;
            const y = 32 + Math.sin(rad) * 28;
            return (
              <circle
                key={idx}
                cx={x}
                cy={y}
                r={idx === 0 || idx === 10 ? 1.3 : 0.9}
                fill={idx / 10 <= value && powered ? '#f59e0b' : '#4b5563'}
              />
            );
          })}
        </svg>

        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(value * 100)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
              e.preventDefault();
              onChange(Math.min(1, value + 0.05));
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
              e.preventDefault();
              onChange(Math.max(0, value - 0.05));
            }
          }}
          className="w-10 h-10 rounded-full dial-knurl border border-[#4a5160] flex items-center justify-center cursor-ns-resize focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          style={{ transform: `rotate(${angle}deg)` }}
        >
          <div className="w-7 h-7 rounded-full bg-[#1e222a] border border-[#3a404d] relative">
            <div className="absolute top-0.5 left-1/2 -translate-x-1/2 w-0.5 h-2.5 bg-amber-400 rounded-full" />
          </div>
        </div>
      </div>

      <div className="text-center">
        <div className="font-display text-[11px] font-semibold tracking-wider text-zinc-300 whitespace-nowrap">
          {label}
        </div>
        <div className="font-mono text-[10px] tabular-nums text-zinc-400">
          {Math.round(value * 100)}%
        </div>
      </div>
    </div>
  );
};
