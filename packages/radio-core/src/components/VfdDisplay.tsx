import React, { useMemo } from 'react';
import {
  BANDS,
  BandId,
  formatFreqMhz,
  RadioMode,
  RemoteOperator,
} from '@axycode/radio-types';

interface SpectrumMarker {
  freqKhz: number;
  count: number;
  operators: RemoteOperator[];
  representative: RemoteOperator;
  anyTx: boolean;
}

function groupSpectrumMarkers(operators: RemoteOperator[]): SpectrumMarker[] {
  const groups: SpectrumMarker[] = [];
  const sorted = [...operators].sort((a, b) => a.freqKhz - b.freqKhz);

  for (const op of sorted) {
    const existing = groups.find((g) => Math.abs(g.freqKhz - op.freqKhz) <= 2.5);
    if (existing) {
      existing.operators.push(op);
      existing.count += 1;
      existing.anyTx = existing.anyTx || op.transmitting;
      if (op.transmitting && !existing.representative.transmitting) {
        existing.representative = op;
      }
    } else {
      groups.push({
        freqKhz: op.freqKhz,
        count: 1,
        operators: [op],
        representative: op,
        anyTx: op.transmitting,
      });
    }
  }

  return groups;
}

interface VfdDisplayProps {
  powered: boolean;
  bandId: BandId;
  freqKhz: number;
  mode: RadioMode;
  stepKhz: number;
  transmitting: boolean;
  scanning: boolean;
  monitorEnabled: boolean;
  rogerEnabled: boolean;
  squelch: number;
  operatorsInBand: RemoteOperator[];
  operatorsOnFreq: RemoteOperator[];
  onTuneToOperator: (op: RemoteOperator) => void;
}

export const VfdDisplay: React.FC<VfdDisplayProps> = ({
  powered,
  bandId,
  freqKhz,
  mode,
  stepKhz,
  transmitting,
  scanning,
  monitorEnabled,
  rogerEnabled,
  squelch,
  operatorsInBand,
  operatorsOnFreq,
  onTuneToOperator,
}) => {
  const band = BANDS[bandId];
  const formatted = formatFreqMhz(freqKhz);
  const spanKhz = band.maxKhz - band.minKhz;
  const cursorPercent = Math.max(
    0,
    Math.min(100, ((freqKhz - band.minKhz) / spanKhz) * 100)
  );

  const spectrumMarkers = useMemo(
    () => groupSpectrumMarkers(operatorsInBand),
    [operatorsInBand]
  );

  const bandMinLabel = (band.minKhz / 1000).toFixed(2);
  const bandMidLabel = ((band.minKhz + spanKhz / 2) / 1000).toFixed(2);
  const bandMaxLabel = (band.maxKhz / 1000).toFixed(2);

  return (
    <div className="vfd-bezel relative rounded-lg border border-[#2a303a] p-4 sm:p-5 overflow-hidden h-full flex flex-col justify-between">
      {/* Scanlines overlay */}
      <div className="vfd-scanlines pointer-events-none absolute inset-0 opacity-60" />

      {!powered ? (
        <div className="relative z-10 h-56 flex flex-col items-center justify-center text-center gap-2 my-auto">
          <div className="font-mono text-4xl sm:text-5xl font-bold tracking-widest text-zinc-800 select-none tabular-nums">
            ---.---.-
          </div>
          <p className="text-xs font-mono text-zinc-600">
            POWER OFF · PRESS POWER
          </p>
        </div>
      ) : (
        <div className="relative z-10 flex flex-col justify-between gap-4 h-full">
          {/* Top Annunciator Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/15 pb-2">
            <div className="flex items-center gap-3 font-mono text-xs">
              <span
                className={`font-bold tracking-wider ${
                  transmitting
                    ? 'text-red-400 drop-shadow-[0_0_6px_rgba(248,113,113,0.7)]'
                    : 'text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.6)]'
                }`}
              >
                {transmitting ? 'TX ON AIR' : 'RX VFO-A'}
              </span>
              <span className="text-emerald-700">·</span>
              <span className="text-amber-300 font-semibold">{band.shortLabel}</span>
              <span className="text-emerald-700">·</span>
              <span className="text-emerald-300 font-semibold">{mode}</span>
              <span className="text-emerald-700">·</span>
              <span className="text-emerald-400/80 tabular-nums">STEP {stepKhz}k</span>
            </div>

            <div className="flex items-center gap-3 font-mono text-[11px] text-emerald-400/80">
              {scanning && (
                <span className="text-amber-300 font-bold">SCANNING</span>
              )}
              {monitorEnabled && <span className="text-amber-300">MONI</span>}
              {rogerEnabled && <span className="text-emerald-300">ROGER</span>}
              <span className="tabular-nums">SQL {Math.round(squelch * 100)}%</span>
            </div>
          </div>

          {/* Primary VFD Frequency Readout */}
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-1 font-mono tabular-nums select-none min-w-0">
              <span className="text-3xl sm:text-4xl xl:text-[42px] font-bold tracking-tight text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.45)]">
                {formatted.mhz.trim()}.{formatted.khz}
              </span>
              <span className="text-xl sm:text-2xl font-bold text-amber-400/90 drop-shadow-[0_0_8px_rgba(251,191,36,0.35)]">
                .{formatted.hundreds}
              </span>
              <span className="ml-1.5 text-xs sm:text-sm font-semibold text-emerald-400/80">
                MHz
              </span>
            </div>

            <div className="text-right font-mono text-xs text-emerald-300/80 tabular-nums shrink-0">
              <div>ON BAND: {operatorsInBand.length}</div>
              <div className="text-emerald-500/80">ON FREQ: {operatorsOnFreq.length}</div>
            </div>
          </div>

          {/* Band Activity Spectrum Strip (Clickable tuning scale) */}
          <div className="flex flex-col gap-1.5">
            <div className="relative h-12 rounded border border-emerald-500/20 bg-[#050807] overflow-hidden">
              {/* Subtle vertical grid lines */}
              <div className="pointer-events-none absolute inset-0 flex justify-between px-4 opacity-20">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div key={idx} className="w-px h-full bg-emerald-400" />
                ))}
              </div>

              {/* Active peer blips — grouped by frequency; show ×N when >1 */}
              {spectrumMarkers.map((marker) => {
                const pos = Math.max(
                  2,
                  Math.min(98, ((marker.freqKhz - band.minKhz) / spanKhz) * 100)
                );
                const onThisFreq = Math.abs(marker.freqKhz - freqKhz) <= 2.5;
                const label =
                  marker.count > 1 ? `×${marker.count}` : marker.representative.callsign;
                const title = marker.operators
                  .map(
                    (op) =>
                      `${op.callsign} · ${(op.freqKhz / 1000).toFixed(3)} MHz (${op.mode})`
                  )
                  .join('\n');
                return (
                  <button
                    key={`${marker.freqKhz}-${marker.representative.operatorId}`}
                    type="button"
                    onClick={() => onTuneToOperator(marker.representative)}
                    title={title}
                    className="group absolute bottom-0 -translate-x-1/2 flex flex-col items-center cursor-pointer px-1 focus:outline-none"
                    style={{ left: `${pos}%` }}
                  >
                    <span
                      className={`font-mono text-[9px] leading-none mb-1 whitespace-nowrap px-1 rounded ${
                        marker.anyTx
                          ? 'text-red-300 bg-red-950/80'
                          : onThisFreq
                            ? 'text-amber-200'
                            : 'text-emerald-300/80 group-hover:text-amber-200'
                      }`}
                    >
                      {label}
                    </span>
                    <span
                      className={`w-1.5 rounded-t transition-all ${
                        marker.anyTx
                          ? 'h-6 bg-red-400 shadow-[0_0_8px_#f87171]'
                          : onThisFreq
                            ? 'h-5 bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                            : 'h-4 bg-emerald-400/80 group-hover:bg-amber-300'
                      }`}
                    />
                  </button>
                );
              })}

              {/* Current VFO Tuned Needle */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] transition-all duration-75"
                style={{ left: `${cursorPercent}%` }}
              />
            </div>

            <div className="flex justify-between font-mono text-[10px] text-emerald-500/75 tabular-nums">
              <span>{bandMinLabel} MHz</span>
              <span>{bandMidLabel} MHz</span>
              <span>{bandMaxLabel} MHz</span>
            </div>
          </div>

          {/* Operators currently on frequency */}
          <div className="border-t border-emerald-500/15 pt-2.5 min-h-[54px]">
            {operatorsOnFreq.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {operatorsOnFreq.map((op) => (
                  <div
                    key={op.operatorId}
                    className="flex items-center justify-between gap-3 font-mono text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                          op.transmitting || op.audioLevel > 0.08
                            ? 'bg-red-400 shadow-[0_0_6px_#f87171]'
                            : 'bg-emerald-400'
                        }`}
                      />
                      <span className="font-bold text-amber-200 truncate">
                        {op.callsign}
                      </span>
                      <span className="text-emerald-500/80">·</span>
                      <span className="text-emerald-300/80 tabular-nums">
                        {(op.freqKhz / 1000).toFixed(3)} {op.mode}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[11px] text-emerald-400/80">
                      <span>
                        {op.transmitting ? 'TRANSMITTING' : 'RECEIVING'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-emerald-400/70">
                <span>
                  {operatorsInBand.length > 0
                    ? 'No signal on this frequency · Pick a blip on the strip above or SCAN'
                    : 'Frequency clear · Waiting for operators on the P2P DHT mesh'}
                </span>
                {operatorsInBand.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onTuneToOperator(operatorsInBand[0])}
                    className="text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer whitespace-nowrap"
                  >
                    Tune to {operatorsInBand[0].callsign}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
