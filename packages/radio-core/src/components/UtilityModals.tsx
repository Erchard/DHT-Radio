import React, { useMemo, useState } from 'react';
import { Download, X } from 'lucide-react';
import { RemoteOperator } from '@axycode/radio-types';
import { downloadRustDesktopZip, RUST_DHT_PREVIEW } from '../rustProjectArchive';

interface NetworkModalProps {
  open: boolean;
  onClose: () => void;
  powered: boolean;
  operators: RemoteOperator[];
  onTuneToOperator: (op: RemoteOperator) => void;
}

interface ChannelGroup {
  freqKhz: number;
  count: number;
  operators: RemoteOperator[];
  representative: RemoteOperator;
}

function groupOperatorsByChannel(operators: RemoteOperator[]): ChannelGroup[] {
  const groups: ChannelGroup[] = [];
  const sorted = [...operators].sort((a, b) => a.freqKhz - b.freqKhz);

  for (const op of sorted) {
    const existing = groups.find((g) => Math.abs(g.freqKhz - op.freqKhz) <= 2.5);
    if (existing) {
      existing.operators.push(op);
      existing.count += 1;
      if (op.transmitting && !existing.representative.transmitting) {
        existing.representative = op;
      }
    } else {
      groups.push({
        freqKhz: op.freqKhz,
        count: 1,
        operators: [op],
        representative: op,
      });
    }
  }

  return groups.sort((a, b) => a.freqKhz - b.freqKhz);
}

export const NetworkModal: React.FC<NetworkModalProps> = ({
  open,
  onClose,
  powered,
  operators,
  onTuneToOperator,
}) => {
  const channels = useMemo(() => groupOperatorsByChannel(operators), [operators]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="P2P network channels"
    >
      <div className="w-full max-w-lg rounded-lg border border-[#343a46] bg-[#161920] text-zinc-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2a2f3a] bg-[#1d2129]">
          <h2 className="font-display text-sm font-bold tracking-wider uppercase text-amber-300">
            Channels
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[80vh] overflow-y-auto radio-scroll">
          {!powered ? (
            <div className="p-4 rounded bg-[#0f1217] border border-[#262b35] text-xs font-mono text-zinc-400">
              Power on to see channels.
            </div>
          ) : channels.length === 0 ? (
            <div className="p-4 rounded bg-[#0f1217] border border-[#262b35] text-xs font-mono text-zinc-400">
              No channels yet.
            </div>
          ) : (
            <div className="rounded border border-[#262b35] bg-[#0f1217] divide-y divide-[#1e232c]">
              {channels.map((ch) => (
                <div
                  key={`${ch.freqKhz}-${ch.representative.operatorId}`}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs font-mono"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-zinc-100 tabular-nums font-bold">
                      {(ch.freqKhz / 1000).toFixed(3)} MHz
                    </span>
                    <span className="text-emerald-400">{ch.representative.mode}</span>
                    <span className="text-amber-300 tabular-nums">{ch.count}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onTuneToOperator(ch.representative);
                      onClose();
                    }}
                    className="px-2.5 py-1 rounded bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 border border-amber-500/30 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Tune
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface RustDesktopModalProps {
  open: boolean;
  onClose: () => void;
}

export const RustDesktopModal: React.FC<RustDesktopModalProps> = ({ open, onClose }) => {
  const [downloading, setDownloading] = useState(false);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Download desktop sources"
    >
      <div className="w-full max-w-2xl rounded-lg border border-[#343a46] bg-[#161920] text-zinc-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2a2f3a] bg-[#1d2129]">
          <h2 className="font-display text-sm font-bold tracking-wider uppercase text-amber-300">
            Download (win/mac)
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4 max-h-[80vh] overflow-y-auto radio-scroll">
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            The project repo (<span className="font-mono text-amber-300">rust-desktop/</span>) includes a native desktop build on{' '}
            <span className="font-semibold text-white">Rust + Tauri v2 + libp2p</span> with an embedded{' '}
            <span className="font-mono text-emerald-300">Kademlia DHT + mDNS + GossipSub</span> node for Windows (.exe/.msi) and macOS (.app/.dmg).
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded bg-[#0f1217] border border-[#262b35]">
            <div className="text-xs font-mono text-zinc-300">
              <div>
                Build: <span className="text-amber-300">cargo tauri build</span>
              </div>
              <div className="text-zinc-500 mt-0.5">
                Stack: libp2p 0.54 · Kademlia DHT · mDNS · QUIC/TCP · WebRTC Audio
              </div>
            </div>
            <button
              type="button"
              disabled={downloading}
              onClick={async () => {
                setDownloading(true);
                try {
                  await downloadRustDesktopZip();
                } finally {
                  setDownloading(false);
                }
              }}
              className="keycap-btn px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              {downloading ? 'Packaging...' : 'Download Rust sources (.zip)'}
            </button>
          </div>

          <div>
            <div className="text-xs font-mono text-zinc-400 mb-1.5">
              rust-desktop/src/dht_node.rs (Kademlia DHT + mDNS node snippet):
            </div>
            <pre className="p-3 rounded bg-[#0a0c10] border border-[#232833] text-[11px] font-mono text-emerald-300/90 overflow-x-auto max-h-60 radio-scroll">
              {RUST_DHT_PREVIEW.slice(0, 1950)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
