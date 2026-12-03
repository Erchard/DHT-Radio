import React, { useEffect, useRef } from 'react';

interface AnalogSMeterProps {
  powered: boolean;
  transmitting: boolean;
  levelRef: React.MutableRefObject<number>;
}

export const AnalogSMeter: React.FC<AnalogSMeterProps> = ({
  powered,
  transmitting,
  levelRef,
}) => {
  const needleRef = useRef<SVGLineElement | null>(null);
  const currentAngleRef = useRef(-46);
  const velocityRef = useRef(0);

  useEffect(() => {
    let rafId = 0;

    const animate = () => {
      const targetLevel = powered ? Math.max(0, Math.min(1, levelRef.current)) : 0;
      // Meter sweep from -46 deg (resting left) to +46 deg (full scale right)
      const targetAngle = -46 + targetLevel * 92;

      // Damped spring physics simulating physical moving-coil needle
      const stiffness = 0.16;
      const damping = 0.72;
      const force = (targetAngle - currentAngleRef.current) * stiffness;
      velocityRef.current = (velocityRef.current + force) * damping;
      currentAngleRef.current += velocityRef.current;

      if (needleRef.current) {
        needleRef.current.setAttribute(
          'transform',
          `rotate(${currentAngleRef.current.toFixed(2)} 130 112)`
        );
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [powered, levelRef]);

  return (
    <div
      className="relative w-full h-36 rounded-md overflow-hidden border border-[#2c313b] select-none"
      style={{
        background: powered
          ? 'radial-gradient(ellipse at 50% 85%, #4a3412 0%, #241a0b 65%, #120e07 100%)'
          : 'linear-gradient(180deg, #121418 0%, #0a0c0f 100%)',
        boxShadow:
          'inset 0 4px 12px rgba(0,0,0,0.9), inset 0 0 0 1px rgba(255,255,255,0.04)',
      }}
    >
      {/* Glass reflection glare */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          background:
            'linear-gradient(135deg, rgba(255,255,255,0.22) 0%, transparent 45%, rgba(0,0,0,0.4) 100%)',
        }}
      />

      <svg
        viewBox="0 0 260 120"
        className="w-full h-full"
        aria-label="Аналоговий S-метр та вимірювач потужності"
      >
        {/* S-Meter top arc */}
        <path
          d="M 46 72 A 95 95 0 0 1 180 42"
          fill="none"
          stroke={powered ? '#f5d487' : '#3a404a'}
          strokeWidth="1.5"
        />
        {/* +20 / +40 dB red over-S9 zone */}
        <path
          d="M 180 42 A 95 95 0 0 1 214 72"
          fill="none"
          stroke={powered ? '#ef4444' : '#4a2528'}
          strokeWidth="2.5"
        />

        {/* Lower RF PWR arc */}
        <path
          d="M 56 84 A 82 82 0 0 0 204 84"
          fill="none"
          stroke="transparent"
        />
        <path
          d="M 58 84 A 82 82 0 0 1 202 84"
          fill="none"
          stroke={powered ? '#9ca3af' : '#2d323b'}
          strokeWidth="1"
          strokeDasharray="2 3"
        />

        {/* Scale ticks */}
        {[
          { angle: -44, label: '1', red: false },
          { angle: -33, label: '3', red: false },
          { angle: -22, label: '5', red: false },
          { angle: -10, label: '7', red: false },
          { angle: 2, label: '9', red: false },
          { angle: 16, label: '+20', red: true },
          { angle: 31, label: '+40', red: true },
          { angle: 44, label: 'dB', red: true },
        ].map((tick) => {
          const rad = ((tick.angle - 90) * Math.PI) / 180;
          const x1 = 130 + Math.cos(rad) * 86;
          const y1 = 112 + Math.sin(rad) * 86;
          const x2 = 130 + Math.cos(rad) * 95;
          const y2 = 112 + Math.sin(rad) * 95;
          const lx = 130 + Math.cos(rad) * 73;
          const ly = 112 + Math.sin(rad) * 73;
          return (
            <g key={tick.label}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={
                  powered
                    ? tick.red
                      ? '#ef4444'
                      : '#fde68a'
                    : '#3f4551'
                }
                strokeWidth="1.5"
              />
              <text
                x={lx}
                y={ly + 3}
                textAnchor="middle"
                fontSize="8.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
                fill={
                  powered
                    ? tick.red
                      ? '#f87171'
                      : '#fef3c7'
                    : '#474e5c'
                }
              >
                {tick.label}
              </text>
            </g>
          );
        })}

        {/* Scale Legend */}
        <text
          x="36"
          y="96"
          fontSize="8"
          fontFamily="Chakra Petch, sans-serif"
          fontWeight="700"
          fill={powered ? '#fbbf24' : '#3d434f'}
        >
          S-UNIT
        </text>
        <text
          x="224"
          y="96"
          textAnchor="end"
          fontSize="8"
          fontFamily="Chakra Petch, sans-serif"
          fontWeight="700"
          fill={powered ? (transmitting ? '#ef4444' : '#9ca3af') : '#3d434f'}
        >
          RF PWR
        </text>

        {/* Moving Needle */}
        <line
          ref={needleRef}
          x1="130"
          y1="112"
          x2="130"
          y2="24"
          stroke={powered ? (transmitting ? '#ff4d4d' : '#ff9f1c') : '#525866'}
          strokeWidth="2"
          strokeLinecap="round"
          transform="rotate(-46 130 112)"
        />

        {/* Needle Pivot Cap */}
        <circle cx="130" cy="112" r="10" fill="#181b21" stroke="#373d49" strokeWidth="1.5" />
        <circle cx="130" cy="112" r="4" fill="#0d0f13" />
      </svg>

      {/* TX Lamp indicator inside meter corner */}
      <div className="absolute top-2 left-2.5 flex items-center gap-1.5">
        <span
          className={`inline-block w-2 h-2 rounded-full transition-colors duration-150 ${
            powered && transmitting
              ? 'bg-red-500 shadow-[0_0_8px_#ef4444]'
              : powered
              ? 'bg-emerald-500/80 shadow-[0_0_6px_rgba(16,185,129,0.5)]'
              : 'bg-zinc-700'
          }`}
        />
        <span className="font-mono text-[10px] font-bold tracking-wider text-amber-200/80">
          {!powered ? 'OFF' : transmitting ? 'TX RF' : 'RX SIG'}
        </span>
      </div>
    </div>
  );
};
