'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SPACES,
  SPACE_ID_MARKET_DEMO,
  type MediaMode,
  type SpaceDto,
} from '@axycode/hc-contracts';

export type HcApi = {
  listSpaces: () => Promise<SpaceDto[]>;
  requestFloor: (spaceId: string, mode: MediaMode) => Promise<{ granted: boolean; reason?: string }>;
  releaseFloor: (spaceId: string) => Promise<void>;
  createReport: (input: { spaceId: string; targetUserId: string; reason: string }) => Promise<void>;
  getEntitlement: () => Promise<{ productId: string; videoMaxHeight: number }>;
  listMarketplace: () => Promise<typeof SPACE_ID_MARKET_DEMO>;
};

const defaultApi: HcApi = {
  listSpaces: async () => DEFAULT_SPACES,
  requestFloor: async () => ({ granted: true }),
  releaseFloor: async () => undefined,
  createReport: async () => undefined,
  getEntitlement: async () => ({ productId: 'FREE', videoMaxHeight: 480 }),
  listMarketplace: async () => SPACE_ID_MARKET_DEMO,
};

type DialogKind =
  | null
  | 'explore'
  | 'create'
  | 'enter'
  | 'people'
  | 'settings'
  | 'market'
  | 'report'
  | 'admin';

export interface HcShellProps {
  api?: Partial<HcApi>;
  handle?: string;
  ageGateRequired?: boolean;
  onAgeConfirmed?: () => void;
}

export function HcShell({
  api: apiPartial,
  handle = 'AXY_USER',
  ageGateRequired = false,
  onAgeConfirmed,
}: HcShellProps) {
  const api = useMemo(() => ({ ...defaultApi, ...apiPartial }), [apiPartial]);
  const [spaces, setSpaces] = useState<SpaceDto[]>(DEFAULT_SPACES);
  const [active, setActive] = useState<SpaceDto>(DEFAULT_SPACES[0]);
  const [mode, setMode] = useState<MediaMode>('voice');
  const [held, setHeld] = useState(false);
  const [connected, setConnected] = useState(true);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set(['0144']));
  const [nav, setNav] = useState<'spaces' | 'people' | 'activity' | 'settings'>('spaces');
  const [ageOk, setAgeOk] = useState(!ageGateRequired);
  const [birthYear, setBirthYear] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<SpaceDto['type']>('Open');
  const [joinId, setJoinId] = useState('');
  const [reportReason, setReportReason] = useState('abuse');

  useEffect(() => {
    void api.listSpaces().then(setSpaces);
  }, [api]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const beginSpeak = useCallback(async () => {
    if (held || !connected || !ageOk) return;
    const res = await api.requestFloor(active.spaceId, mode);
    if (!res.granted) {
      showToast(res.reason || 'Floor busy — request queued');
      return;
    }
    setHeld(true);
  }, [held, connected, ageOk, api, active.spaceId, mode, showToast]);

  const endSpeak = useCallback(async () => {
    if (!held) return;
    setHeld(false);
    await api.releaseFloor(active.spaceId);
  }, [held, api, active.spaceId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (dialog) return;
      e.preventDefault();
      void beginSpeak();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') void endSpeak();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', () => void endSpeak());
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [beginSpeak, endSpeak, dialog]);

  const tagClass =
    active.type === 'Private' ? 'private' : active.type === 'Premium' ? 'premium' : '';

  if (!ageOk) {
    return (
      <div className="hc-root">
        <div className="hc-dialog-backdrop">
          <div className="hc-dialog">
            <h2>Age verification</h2>
            <p className="hc-notice">
              AXYGATE HC requires users to be at least 13 (or the minimum age in your region). Free
              mesh at /free/ remains separate and anonymous.
            </p>
            <label>
              Birth year
              <input
                inputMode="numeric"
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="YYYY"
              />
            </label>
            <button
              type="button"
              className="hc-primary"
              onClick={() => {
                const y = Number(birthYear);
                const age = new Date().getFullYear() - y;
                if (!y || age < 13 || age > 120) {
                  showToast('You must meet the minimum age to continue.');
                  return;
                }
                setAgeOk(true);
                onAgeConfirmed?.();
              }}
            >
              Confirm and continue
            </button>
          </div>
        </div>
        {toast ? <div className="hc-toast">{toast}</div> : null}
      </div>
    );
  }

  return (
    <div className={`hc-root${held ? ' talking' : ''}`}>
      <div className="hc-shell">
        <div className="hc-mast">
          <div className="hc-brand">
            <div>
              <strong>AXYGATE HC</strong>
              <small>HUMAN CONNECTION</small>
            </div>
          </div>
          <div className="hc-product-tabs" aria-label="Product">
            <span className="active">Pro</span>
            <a href="/free/">Free</a>
          </div>
        </div>

        <div className="hc-app">
          <header className="hc-topbar">
            <div className="hc-brand">
              <div>
                <strong style={{ fontSize: 15 }}>AXYGATE HC</strong>
                <small>Human Connection</small>
              </div>
            </div>
            <nav className="hc-topnav" aria-label="Main">
              {(
                [
                  ['spaces', 'Spaces'],
                  ['people', 'People'],
                  ['activity', 'Activity'],
                  ['settings', 'Settings'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={nav === id ? 'active' : ''}
                  onClick={() => {
                    setNav(id);
                    if (id === 'people') setDialog('people');
                    if (id === 'settings') setDialog('settings');
                    if (id === 'activity') showToast('No recent activity');
                    if (id === 'spaces') setDialog('explore');
                  }}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  width: 35,
                  height: 35,
                  borderRadius: '50%',
                  display: 'grid',
                  placeItems: 'center',
                  background: 'linear-gradient(135deg,#525d9e,#1b3854)',
                  border: '1px solid #8ca7d2',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {handle.slice(0, 2).toUpperCase()}
              </span>
              <span style={{ fontSize: 12 }}>{handle}</span>
            </div>
          </header>

          <div className="hc-grid">
            <aside className="hc-sidebar">
              <div className="hc-sectionlabel">
                Spaces
                <button type="button" aria-label="Create" onClick={() => setDialog('create')}>
                  +
                </button>
              </div>
              <div className="hc-space-list">
                {spaces.slice(0, 4).map((s) => (
                  <button
                    key={s.spaceId}
                    type="button"
                    className={`hc-space${s.spaceId === active.spaceId && connected ? ' selected' : ''}`}
                    onClick={() => {
                      setActive(s);
                      setConnected(true);
                      void endSpeak();
                      showToast(`Entered ${s.name}`);
                    }}
                  >
                    <span className="labels">
                      <b>{s.name}</b>
                      <small>
                        {s.type === 'Private'
                          ? 'Invite only'
                          : `${s.type} Space · ${s.count} connected`}
                      </small>
                    </span>
                  </button>
                ))}
              </div>
              <div className="hc-sectionlabel" style={{ borderTop: '1px solid var(--hc-line)', paddingTop: 15 }}>
                Quick actions
              </div>
              <div className="hc-quick">
                <button type="button" onClick={() => setDialog('explore')}>
                  Explore Spaces
                </button>
                <button type="button" onClick={() => setDialog('create')}>
                  Create Space
                </button>
                <button type="button" onClick={() => setDialog('enter')}>
                  Enter Space
                </button>
                <button type="button" onClick={() => setDialog('market')}>
                  Marketplace
                </button>
                <button type="button" onClick={() => setDialog('admin')}>
                  Admin / Cases
                </button>
                <button type="button" onClick={() => setDialog('report')}>
                  Report
                </button>
              </div>
              <div style={{ marginTop: 'auto', fontSize: 11, color: 'var(--hc-muted)' }}>
                HC control plane · isolated from Free mesh
                <br />
                No recording · LiveKit publish only with floor grant
              </div>
            </aside>

            <main className="hc-main">
              <div className="hc-spacehead">
                <div>
                  <div className="hc-titleline">
                    <h1>{active.name}</h1>
                    <span className={`hc-tag ${tagClass}`}>{active.type} Space</span>
                  </div>
                  <p style={{ margin: '5px 0 0', fontSize: 12, color: '#aebbd0' }}>
                    {connected ? `${active.count} connected` : 'Not connected'} · Demo / API
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(active.spaceId);
                        showToast(`Copied Space ID ${active.spaceId}`);
                      } catch {
                        showToast(active.spaceId);
                      }
                    }}
                  >
                    Space ID <b>{active.spaceId}</b>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFavorites((prev) => {
                        const next = new Set(prev);
                        if (next.has(active.spaceId)) next.delete(active.spaceId);
                        else next.add(active.spaceId);
                        return next;
                      });
                    }}
                  >
                    {favorites.has(active.spaceId) ? '★' : '☆'}
                  </button>
                </div>
              </div>

              <div className="hc-scene">
                {mode === 'video_voice' && held ? (
                  <div className="hc-video-feather">Local / remote video stage (single speaker)</div>
                ) : (
                  <div className="hc-orb" aria-hidden="true" />
                )}
                <div className="hc-corestatus" role="status">
                  {held
                    ? mode === 'video_voice'
                      ? 'Speaking with video'
                      : 'Speaking…'
                    : connected
                      ? 'Ready to connect'
                      : 'Disconnected'}
                </div>
                <p className="hc-corehint">
                  {held
                    ? 'Your turn · one person at a time'
                    : 'Hold to speak · server floor grant required'}
                </p>
              </div>

              <div className="hc-floor">
                <div className="hc-segmented" role="group" aria-label="Transmission mode">
                  <button
                    type="button"
                    className={mode === 'voice' ? 'chosen' : ''}
                    onClick={() => {
                      void endSpeak();
                      setMode('voice');
                    }}
                  >
                    Voice
                  </button>
                  <button
                    type="button"
                    className={mode === 'video_voice' ? 'chosen' : ''}
                    onClick={() => {
                      void endSpeak();
                      setMode('video_voice');
                      showToast('Video + Voice selected. Camera only while holding Speak.');
                    }}
                  >
                    Video + Voice
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 12, width: '100%', justifyContent: 'center' }}>
                  <button
                    type="button"
                    onClick={() => {
                      void endSpeak();
                      setConnected((c) => !c);
                      showToast(connected ? 'Left space' : 'Rejoined space');
                    }}
                  >
                    {connected ? 'Leave' : 'Join'}
                  </button>
                  <button
                    type="button"
                    className="hc-speak"
                    disabled={!connected}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      void beginSpeak();
                    }}
                    onPointerUp={() => void endSpeak()}
                    onPointerCancel={() => void endSpeak()}
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    {held ? 'RELEASE TO STOP' : connected ? 'HOLD TO SPEAK' : 'ENTER A SPACE'}
                  </button>
                  <button type="button" onClick={() => setDialog('settings')}>
                    ⚙
                  </button>
                </div>
              </div>
            </main>
          </div>

          <nav className="hc-mobile-nav" aria-label="Mobile">
            <button type="button" onClick={() => setDialog('explore')}>
              Spaces
            </button>
            <button type="button" onClick={() => setDialog('people')}>
              People
            </button>
            <button type="button" onClick={() => setDialog('create')}>
              Create
            </button>
            <button type="button" onClick={() => setDialog('settings')}>
              More
            </button>
          </nav>
        </div>
      </div>

      {dialog ? (
        <div className="hc-dialog-backdrop" onClick={() => setDialog(null)}>
          <div className="hc-dialog" onClick={(e) => e.stopPropagation()}>
            {dialog === 'explore' ? (
              <>
                <h2>Explore Spaces</h2>
                {spaces.map((s) => (
                  <div className="hc-rowitem" key={s.spaceId}>
                    <div>
                      <b>{s.name}</b>
                      <small style={{ display: 'block', color: 'var(--hc-muted)' }}>
                        {s.spaceId} · {s.type}
                      </small>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActive(s);
                        setConnected(true);
                        setDialog(null);
                      }}
                    >
                      Enter
                    </button>
                  </div>
                ))}
              </>
            ) : null}

            {dialog === 'create' ? (
              <>
                <h2>Create Space</h2>
                <label>
                  Space name
                  <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={40} />
                </label>
                <label>
                  Type
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as SpaceDto['type'])}
                  >
                    <option>Open</option>
                    <option>Private</option>
                    <option>Premium</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="hc-primary"
                  onClick={() => {
                    const name = newName.trim();
                    if (name.length < 3) return;
                    const spaceId = String(Math.floor(100000 + Math.random() * 900000));
                    const created: SpaceDto = {
                      id: `sp-${spaceId}`,
                      spaceId,
                      name,
                      type: newType,
                      count: 1,
                    };
                    setSpaces((prev) => [...prev, created]);
                    setActive(created);
                    setConnected(true);
                    setNewName('');
                    setDialog(null);
                    showToast(`Created ${name}`);
                  }}
                >
                  Create Space
                </button>
              </>
            ) : null}

            {dialog === 'enter' ? (
              <>
                <h2>Enter Space</h2>
                <label>
                  Space ID
                  <input value={joinId} onChange={(e) => setJoinId(e.target.value)} placeholder="0144" />
                </label>
                <button
                  type="button"
                  className="hc-primary"
                  onClick={() => {
                    const s = spaces.find((x) => x.spaceId === joinId.trim());
                    if (!s) {
                      showToast('Space not found');
                      return;
                    }
                    setActive(s);
                    setConnected(true);
                    setDialog(null);
                  }}
                >
                  Enter
                </button>
              </>
            ) : null}

            {dialog === 'people' ? (
              <>
                <h2>People in this Space</h2>
                <p className="hc-notice">{active.count} connected · illustrative roster</p>
                {['Ava R.', 'Leo M.', 'Mia K.', handle].map((n, i) => (
                  <div className="hc-rowitem" key={n}>
                    <div>
                      <b>{n}</b>
                      <small style={{ display: 'block', color: 'var(--hc-muted)' }}>
                        {i === 3 ? 'You' : 'Listening'}
                      </small>
                    </div>
                    {i !== 3 ? (
                      <button type="button" onClick={() => setDialog('report')}>
                        Report
                      </button>
                    ) : null}
                  </div>
                ))}
              </>
            ) : null}

            {dialog === 'settings' ? (
              <>
                <h2>Settings</h2>
                <p className="hc-notice">
                  HC uses server floor + LiveKit. Free radio at /free/ is a separate anonymous mesh.
                </p>
                <button type="button" className="hc-primary" onClick={() => setDialog(null)}>
                  Done
                </button>
              </>
            ) : null}

            {dialog === 'market' ? (
              <>
                <h2>Space ID Marketplace</h2>
                <p className="hc-notice">P1 commerce scaffold — no payment processed in this build.</p>
                {SPACE_ID_MARKET_DEMO.map((row) => (
                  <div className="hc-rowitem" key={row.spaceId}>
                    <div>
                      <b>Space ID {row.spaceId}</b>
                      <small style={{ display: 'block', color: 'var(--hc-muted)' }}>
                        {row.tier} · ${row.priceUsd}
                      </small>
                    </div>
                    <button type="button" onClick={() => showToast('Checkout deferred to P1 PSP')}>
                      Reserve
                    </button>
                  </div>
                ))}
              </>
            ) : null}

            {dialog === 'report' ? (
              <>
                <h2>Report</h2>
                <label>
                  Reason
                  <select value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                    <option value="abuse">Abuse</option>
                    <option value="spam">Spam</option>
                    <option value="illegal">Illegal content</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="hc-primary"
                  onClick={async () => {
                    await api.createReport({
                      spaceId: active.spaceId,
                      targetUserId: 'remote-demo',
                      reason: reportReason,
                    });
                    setDialog(null);
                    showToast('Report submitted to Trust & Safety');
                  }}
                >
                  Submit report
                </button>
              </>
            ) : null}

            {dialog === 'admin' ? (
              <>
                <h2>Admin / Cases</h2>
                <p className="hc-notice">MVP moderator view — cases arrive from Report flow via API.</p>
                <div className="hc-rowitem">
                  <div>
                    <b>Open queue</b>
                    <small style={{ display: 'block', color: 'var(--hc-muted)' }}>
                      Use GET /api/v1/admin/cases on HC core
                    </small>
                  </div>
                </div>
                <button type="button" className="hc-primary" onClick={() => setDialog(null)}>
                  Close
                </button>
              </>
            ) : null}

            <button type="button" style={{ marginTop: 12, width: '100%' }} onClick={() => setDialog(null)}>
              Close
            </button>
          </div>
        </div>
      ) : null}

      {toast ? <div className="hc-toast">{toast}</div> : null}
    </div>
  );
}
