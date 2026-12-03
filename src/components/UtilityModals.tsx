import React, { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { NetworkStats, RemoteOperator } from '../lib/radioTypes';
import { downloadRustDesktopZip, RUST_DHT_PREVIEW } from '../lib/rustProjectArchive';

interface NetworkModalProps {
  open: boolean;
  onClose: () => void;
  powered: boolean;
  stats: NetworkStats;
  operators: RemoteOperator[];
  onCreateOffer: () => Promise<string>;
  onAcceptOffer: (code: string) => Promise<string>;
  onAcceptAnswer: (code: string) => Promise<void>;
  onTuneToOperator: (op: RemoteOperator) => void;
}

export const NetworkModal: React.FC<NetworkModalProps> = ({
  open,
  onClose,
  powered,
  stats,
  operators,
  onCreateOffer,
  onAcceptOffer,
  onAcceptAnswer,
  onTuneToOperator,
}) => {
  const [offerCode, setOfferCode] = useState('');
  const [inputCode, setInputCode] = useState('');
  const [answerCode, setAnswerCode] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const copyText = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Decentralized P2P network"
    >
      <div className="w-full max-w-2xl rounded-lg border border-[#343a46] bg-[#161920] text-zinc-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2a2f3a] bg-[#1d2129]">
          <h2 className="font-display text-sm font-bold tracking-wider uppercase text-amber-300">
            Decentralized P2P Network (Zero Central Server)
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

        <div className="p-5 flex flex-col gap-5 max-h-[80vh] overflow-y-auto radio-scroll">
          {/* Live Telemetry Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
            <div className="p-3 rounded bg-[#0f1217] border border-[#262b35]">
              <div className="text-zinc-400 mb-1">Nostr Relays</div>
              <div className="text-base font-bold text-emerald-400">
                {powered ? `${stats.relaysConnected}/${stats.relaysTotal}` : 'OFF'}
              </div>
            </div>
            <div className="p-3 rounded bg-[#0f1217] border border-[#262b35]">
              <div className="text-zinc-400 mb-1">WebRTC Peers</div>
              <div className="text-base font-bold text-amber-300">
                {powered ? stats.directPeers : 0}
              </div>
            </div>
            <div className="p-3 rounded bg-[#0f1217] border border-[#262b35]">
              <div className="text-zinc-400 mb-1">Operators</div>
              <div className="text-base font-bold text-zinc-100">
                {powered ? operators.length : 0}
              </div>
            </div>
            <div className="p-3 rounded bg-[#0f1217] border border-[#262b35]">
              <div className="text-zinc-400 mb-1">Local Bridge</div>
              <div className="text-base font-bold text-emerald-300">
                {powered && stats.localBridgeActive ? 'ACTIVE' : 'OFF'}
              </div>
            </div>
          </div>

          {/* Discovered Operators Table */}
          <div>
            <div className="text-xs font-display font-semibold tracking-wider uppercase text-zinc-400 mb-2">
              All active operators on the air
            </div>
            {operators.length === 0 ? (
              <div className="p-4 rounded bg-[#0f1217] border border-[#262b35] text-xs font-mono text-zinc-400">
                {powered
                  ? 'No other operators yet. Open a second tab to test or exchange a direct connection code below.'
                  : 'Turn station POWER on to join the decentralized net.'}
              </div>
            ) : (
              <div className="rounded border border-[#262b35] bg-[#0f1217] divide-y divide-[#1e232c]">
                {operators.map((op) => (
                  <div
                    key={op.operatorId}
                    className="flex items-center justify-between px-3.5 py-2.5 text-xs font-mono"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-amber-300">{op.callsign}</span>
                      <span className="text-zinc-400 tabular-nums">
                        {(op.freqKhz / 1000).toFixed(3)} MHz
                      </span>
                      <span className="text-emerald-400">{op.mode}</span>
                      <span className="text-zinc-500">{op.transport}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onTuneToOperator(op);
                        onClose();
                      }}
                      className="px-2.5 py-1 rounded bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 border border-amber-500/30 cursor-pointer whitespace-nowrap"
                    >
                      Tune
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Direct Serverless Manual WebRTC Exchange */}
          <div className="border-t border-[#2a2f3a] pt-4 flex flex-col gap-3">
            <div className="text-xs font-display font-semibold tracking-wider uppercase text-zinc-300">
              Direct relay-less P2P (Manual SDP Exchange)
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              If public relays are firewalled, create a direct WebRTC session code and send it to your contact.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!powered}
                onClick={async () => {
                  try {
                    const code = await onCreateOffer();
                    setOfferCode(code);
                    setStatusMsg('Offer created. Send it to your contact.');
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : 'Failed to create offer.');
                  }
                }}
                className="keycap-btn px-3.5 py-2 rounded bg-[#262b35] hover:bg-[#313845] text-xs font-mono text-amber-200 border border-[#3a4252] disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                1. Create Offer
              </button>
              {offerCode && (
                <button
                  type="button"
                  onClick={() => copyText(offerCode)}
                  className="px-3 py-2 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-mono flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy Offer
                </button>
              )}
            </div>

            <textarea
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              placeholder="Paste peer Offer here, or Answer to your Offer..."
              rows={2}
              className="w-full rounded bg-[#0c0e12] border border-[#2b313d] p-2.5 text-xs font-mono text-zinc-200 focus:outline-none focus:border-amber-400"
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!powered || !inputCode.trim()}
                onClick={async () => {
                  try {
                    const ans = await onAcceptOffer(inputCode);
                    setAnswerCode(ans);
                    setStatusMsg('Answer created. Send it to the initiator.');
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : 'Invalid Offer.');
                  }
                }}
                className="keycap-btn px-3.5 py-2 rounded bg-[#262b35] hover:bg-[#313845] text-xs font-mono text-emerald-300 border border-[#3a4252] disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                2. Accept Offer → Answer
              </button>
              <button
                type="button"
                disabled={!powered || !inputCode.trim()}
                onClick={async () => {
                  try {
                    await onAcceptAnswer(inputCode);
                    setStatusMsg('Direct WebRTC link established!');
                  } catch (err) {
                    setStatusMsg(err instanceof Error ? err.message : 'Invalid Answer.');
                  }
                }}
                className="keycap-btn px-3.5 py-2 rounded bg-[#262b35] hover:bg-[#313845] text-xs font-mono text-amber-300 border border-[#3a4252] disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                3. Apply Answer
              </button>
              {answerCode && (
                <button
                  type="button"
                  onClick={() => copyText(answerCode)}
                  className="px-3 py-2 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-mono flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Answer
                </button>
              )}
            </div>

            {statusMsg && (
              <div className="text-xs font-mono text-amber-300">{statusMsg}</div>
            )}
          </div>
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
      aria-label="Rust desktop build"
    >
      <div className="w-full max-w-2xl rounded-lg border border-[#343a46] bg-[#161920] text-zinc-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2a2f3a] bg-[#1d2129]">
          <h2 className="font-display text-sm font-bold tracking-wider uppercase text-amber-300">
            Rust Desktop App (Windows & macOS)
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
            <span className="font-mono text-emerald-300">Kademlia DHT + mDNS + GossipSub</span> node for Windows (.exe/.msi) and macOS (.app/.dmg) with zero central server.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded bg-[#0f1217] border border-[#262b35]">
            <div className="text-xs font-mono text-zinc-300">
              <div>Build: <span className="text-amber-300">cargo tauri build</span></div>
              <div className="text-zinc-500 mt-0.5">Stack: libp2p 0.54 · Kademlia DHT · mDNS · QUIC/TCP · WebRTC Audio</div>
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
