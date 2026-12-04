import { getRelaySockets, joinRoom, type Room, type SendOptions } from 'trystero';
import { BandId, NetworkStats, RadioMode, RemoteOperator } from '@axycode/radio-types';
import type { MeshConfig } from './meshConfig';

export interface LocalBeaconState {
  operatorId: string;
  callsign: string;
  bandId: BandId;
  freqKhz: number;
  mode: RadioMode;
  transmitting: boolean;
  videoEnabled: boolean;
}

type BeaconPayload = {
  operatorId: string;
  callsign: string;
  bandId: string;
  freqKhz: number;
  mode: string;
  transmitting: boolean;
  videoEnabled: boolean;
  ts: number;
};

type GossipPayload = {
  entries: BeaconPayload[];
};

type BcSignalMessage =
  | { type: 'hello'; from: string; beacon: BeaconPayload }
  | { type: 'offer'; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { type: 'answer'; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { type: 'ice'; from: string; to: string; candidate: RTCIceCandidateInit }
  | { type: 'beacon'; from: string; beacon: BeaconPayload }
  | { type: 'bye'; from: string };

type TauriGlobal = {
  core?: {
    invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
  };
  event?: {
    listen: <T>(event: string, cb: (ev: { payload: T }) => void) => Promise<() => void>;
  };
};

export class DecentralizedRadioMesh {
  private operatorId: string;
  private meshConfig: MeshConfig;
  private room: Room | null = null;
  private sendBeaconAction: ((data: BeaconPayload, options?: SendOptions) => Promise<void>) | null = null;
  private sendGossipAction: ((data: GossipPayload, options?: SendOptions) => Promise<void>) | null = null;

  private bc: BroadcastChannel | null = null;
  private tauriUnlisten: (() => void) | null = null;
  private localPeers = new Map<string, RTCPeerConnection>();
  private localStreams = new Map<string, MediaStream>();
  private localVideoStreams = new Map<string, MediaStream>();
  private nostrPeerToOperator = new Map<string, string>();
  private nostrStreams = new Map<string, MediaStream>();
  private nostrVideoStreams = new Map<string, MediaStream>();
  private manualPeers = new Map<string, RTCPeerConnection>();
  private manualVideoStreams = new Map<string, MediaStream>();
  private manualDataChannels = new Map<string, RTCDataChannel>();

  private operators = new Map<string, RemoteOperator>();
  private outboundStream: MediaStream | null = null;
  private outboundVideoStream: MediaStream | null = null;
  private localState: LocalBeaconState;

  private heartbeatTimer: number | null = null;
  private pruneTimer: number | null = null;
  private active = false;

  private onOperatorsChange: (ops: RemoteOperator[]) => void;
  private onStreamChange: (peerKey: string, stream: MediaStream | null) => void;
  private onVideoStreamChange: (peerKey: string, stream: MediaStream | null) => void;
  private onStatsChange: (stats: NetworkStats) => void;

  constructor(
    operatorId: string,
    initialState: LocalBeaconState,
    callbacks: {
      onOperatorsChange: (ops: RemoteOperator[]) => void;
      onStreamChange: (peerKey: string, stream: MediaStream | null) => void;
      onVideoStreamChange?: (peerKey: string, stream: MediaStream | null) => void;
      onStatsChange: (stats: NetworkStats) => void;
    },
    meshConfig: MeshConfig
  ) {
    this.operatorId = operatorId;
    this.localState = initialState;
    this.onOperatorsChange = callbacks.onOperatorsChange;
    this.onStreamChange = callbacks.onStreamChange;
    this.onVideoStreamChange = callbacks.onVideoStreamChange ?? (() => {});
    this.onStatsChange = callbacks.onStatsChange;
    this.meshConfig = meshConfig;
  }

  private getTauri(): TauriGlobal | null {
    const win = window as unknown as { __TAURI__?: TauriGlobal };
    return win.__TAURI__?.core ? win.__TAURI__ : null;
  }

  public start(outboundStream: MediaStream | null): void {
    if (this.active) return;
    this.active = true;
    this.outboundStream = outboundStream;

    this.initBroadcastChannel();
    this.initNostrMesh();
    this.initTauriDht();

    this.heartbeatTimer = window.setInterval(() => {
      this.broadcastBeacon();
      this.emitStats();
    }, 3500);

    this.pruneTimer = window.setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [opId, op] of this.operators) {
        if (now - op.lastSeen > 15000) {
          this.operators.delete(opId);
          changed = true;
        }
      }
      if (changed) this.emitOperators();
    }, 4000);

    this.emitStats();
  }

  public stop(): void {
    this.active = false;
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.pruneTimer !== null) {
      window.clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }

    if (this.bc) {
      try {
        this.bc.postMessage({ type: 'bye', from: this.operatorId } satisfies BcSignalMessage);
        this.bc.close();
      } catch {
        // ignore
      }
      this.bc = null;
    }

    for (const [peerOpId, pc] of this.localPeers) {
      pc.close();
      this.onStreamChange(`local:${peerOpId}`, null);
      this.onVideoStreamChange(`local:${peerOpId}`, null);
    }
    this.localPeers.clear();
    this.localStreams.clear();
    this.localVideoStreams.clear();

    for (const [id, pc] of this.manualPeers) {
      pc.close();
      this.onStreamChange(`manual:${id}`, null);
      this.onVideoStreamChange(`manual:${id}`, null);
    }
    this.manualPeers.clear();
    this.manualVideoStreams.clear();
    this.manualDataChannels.clear();

    for (const [peerId] of this.nostrStreams) {
      this.onStreamChange(`nostr:${peerId}`, null);
    }
    for (const [peerId] of this.nostrVideoStreams) {
      this.onVideoStreamChange(`nostr:${peerId}`, null);
    }
    this.nostrStreams.clear();
    this.nostrVideoStreams.clear();
    this.nostrPeerToOperator.clear();

    if (this.room) {
      this.room.leave().catch(() => {});
      this.room = null;
    }

    if (this.tauriUnlisten) {
      this.tauriUnlisten();
      this.tauriUnlisten = null;
    }

    this.operators.clear();
    this.emitOperators();
    this.emitStats();
  }

  public attachOutboundStream(stream: MediaStream): void {
    this.outboundStream = stream;
    if (this.room) {
      this.room.addStream(stream).catch(() => {});
    }
    for (const [remoteOpId, pc] of this.localPeers) {
      const added = this.attachTracksToPc(pc, stream);
      if (added) this.renegotiateLocalPeer(remoteOpId, pc).catch(() => {});
    }
    for (const [sessionId, pc] of this.manualPeers) {
      const added = this.attachTracksToPc(pc, stream);
      if (added) this.renegotiateManualPeer(sessionId, pc).catch(() => {});
    }
  }

  public attachOutboundVideoStream(stream: MediaStream | null): void {
    const prev = this.outboundVideoStream;
    if (prev && this.room) {
      try {
        this.room.removeStream(prev);
      } catch {
        // ignore
      }
    }

    this.outboundVideoStream = stream;

    if (stream && this.room) {
      this.room.addStream(stream).catch(() => {});
    }

    for (const [remoteOpId, pc] of this.localPeers) {
      let changed = false;
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === 'video') {
          pc.removeTrack(sender);
          changed = true;
        }
      }
      if (stream) {
        if (this.attachTracksToPc(pc, stream)) changed = true;
      }
      if (changed) {
        this.renegotiateLocalPeer(remoteOpId, pc).catch(() => {});
      }
    }

    for (const [sessionId, pc] of this.manualPeers) {
      let changed = false;
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === 'video') {
          pc.removeTrack(sender);
          changed = true;
        }
      }
      if (stream) {
        if (this.attachTracksToPc(pc, stream)) changed = true;
      }
      if (changed) {
        this.renegotiateManualPeer(sessionId, pc).catch(() => {});
      }
    }
  }

  public updateLocalState(next: Partial<LocalBeaconState>): void {
    this.localState = { ...this.localState, ...next };
    if (this.active) {
      this.broadcastBeacon();
    }
  }

  private attachTracksToPc(pc: RTCPeerConnection, stream: MediaStream): boolean {
    const existing = pc.getSenders().map((s) => s.track?.id);
    let added = false;
    for (const track of stream.getTracks()) {
      if (!existing.includes(track.id)) {
        pc.addTrack(track, stream);
        added = true;
      }
    }
    return added;
  }

  private async renegotiateLocalPeer(remoteOpId: string, pc: RTCPeerConnection): Promise<void> {
    if (pc.signalingState !== 'stable') return;
    const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await pc.setLocalDescription(offer);
    this.bc?.postMessage({
      type: 'offer',
      from: this.operatorId,
      to: remoteOpId,
      sdp: pc.localDescription!.toJSON(),
    } satisfies BcSignalMessage);
  }

  private async renegotiateManualPeer(sessionId: string, pc: RTCPeerConnection): Promise<void> {
    const dc = this.manualDataChannels.get(sessionId);
    if (!dc || dc.readyState !== 'open' || pc.signalingState !== 'stable') return;
    const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await pc.setLocalDescription(offer);
    dc.send(JSON.stringify({ type: 'reoffer', sdp: pc.localDescription }));
  }

  private buildBeacon(): BeaconPayload {
    return {
      operatorId: this.operatorId,
      callsign: this.localState.callsign,
      bandId: this.localState.bandId,
      freqKhz: this.localState.freqKhz,
      mode: this.localState.mode,
      transmitting: this.localState.transmitting,
      videoEnabled: this.localState.videoEnabled,
      ts: Date.now(),
    };
  }

  private broadcastBeacon(): void {
    const beacon = this.buildBeacon();

    if (this.sendBeaconAction) {
      this.sendBeaconAction(beacon).catch(() => {});
    }
    if (this.bc) {
      try {
        this.bc.postMessage({
          type: 'beacon',
          from: this.operatorId,
          beacon,
        } satisfies BcSignalMessage);
      } catch {
        // ignore
      }
    }
    for (const dc of this.manualDataChannels.values()) {
      if (dc.readyState === 'open') {
        dc.send(JSON.stringify({ type: 'beacon', beacon }));
      }
    }

    const tauri = this.getTauri();
    if (tauri?.core) {
      tauri.core
        .invoke('dht_broadcast_beacon', {
          beacon: {
            peer_id: beacon.operatorId,
            callsign: beacon.callsign,
            band_id: beacon.bandId,
            freq_khz: beacon.freqKhz,
            mode: beacon.mode,
            transmitting: beacon.transmitting,
            ts_ms: beacon.ts,
          },
        })
        .catch(() => {});
    }
  }

  private initTauriDht(): void {
    const tauri = this.getTauri();
    if (!tauri?.event) return;
    tauri.event
      .listen<{
        peer_id: string;
        callsign: string;
        band_id: string;
        freq_khz: number;
        mode: string;
        transmitting: boolean;
        ts_ms: number;
      }>('dht:beacon', (ev) => {
        const b = ev.payload;
        if (!b || b.peer_id === this.operatorId) return;
        this.ingestBeacon(
          {
            operatorId: b.peer_id,
            callsign: b.callsign,
            bandId: b.band_id,
            freqKhz: b.freq_khz,
            mode: b.mode,
            transmitting: b.transmitting,
            videoEnabled: false,
            ts: b.ts_ms,
          },
          b.peer_id,
          'gossip',
          false
        );
      })
      .then((unlisten) => {
        this.tauriUnlisten = unlisten;
      })
      .catch(() => {});
  }

  private ingestBeacon(
    beacon: BeaconPayload,
    peerId: string,
    transport: RemoteOperator['transport'],
    connected: boolean
  ): void {
    if (!beacon || beacon.operatorId === this.operatorId) return;

    const existing = this.operators.get(beacon.operatorId);
    // Prefer local-webrtc over nostr-webrtc if both exist
    const resolvedTransport =
      existing?.transport === 'local-webrtc' && transport === 'nostr-webrtc'
        ? 'local-webrtc'
        : transport;

    this.operators.set(beacon.operatorId, {
      operatorId: beacon.operatorId,
      peerId,
      callsign: beacon.callsign || 'ANON',
      bandId: (beacon.bandId as BandId) || '20m',
      freqKhz: Number(beacon.freqKhz) || 14200,
      mode: (beacon.mode as RadioMode) || 'USB',
      transmitting: Boolean(beacon.transmitting),
      videoEnabled: Boolean(beacon.videoEnabled),
      audioLevel: existing?.audioLevel ?? 0,
      lastSeen: Date.now(),
      transport: resolvedTransport,
      connected: connected || Boolean(existing?.connected),
    });

    this.emitOperators();
  }

  private initNostrMesh(): void {
    try {
      const room = joinRoom(
        {
          appId: this.meshConfig.appId,
          relayConfig: {
            urls: this.meshConfig.relayUrls,
            redundancy: 3,
          },
          rtcConfig: { iceServers: this.meshConfig.iceServers },
        },
        this.meshConfig.roomId
      );

      this.room = room;

      const beaconAction = room.makeAction<BeaconPayload>('beacon');
      const gossipAction = room.makeAction<GossipPayload>('gossip');
      this.sendBeaconAction = beaconAction.send;
      this.sendGossipAction = gossipAction.send;

      beaconAction.onMessage((data, ctx) => {
        this.nostrPeerToOperator.set(ctx.peerId, data.operatorId);
        this.ingestBeacon(data, ctx.peerId, 'nostr-webrtc', true);
      });

      gossipAction.onMessage((data, ctx) => {
        if (Array.isArray(data?.entries)) {
          for (const entry of data.entries) {
            if (!this.operators.has(entry.operatorId)) {
              this.ingestBeacon(entry, ctx.peerId, 'gossip', false);
            }
          }
        }
      });

      room.onPeerJoin(({ peerId }) => {
        const beacon = this.buildBeacon();
        beaconAction.send(beacon, { target: peerId }).catch(() => {});

        if (this.outboundStream) {
          room.addStream(this.outboundStream, { target: peerId }).catch(() => {});
        }
        if (this.outboundVideoStream) {
          room.addStream(this.outboundVideoStream, { target: peerId }).catch(() => {});
        }

        // Gossip known operators so newly joined peer gets full band map immediately
        const known = Array.from(this.operators.values())
          .slice(0, 24)
          .map((op) => ({
            operatorId: op.operatorId,
            callsign: op.callsign,
            bandId: op.bandId,
            freqKhz: op.freqKhz,
            mode: op.mode,
            transmitting: op.transmitting,
            videoEnabled: op.videoEnabled,
            ts: op.lastSeen,
          }));
        if (known.length > 0 && this.sendGossipAction) {
          this.sendGossipAction({ entries: known }, { target: peerId }).catch(() => {});
        }
        this.emitStats();
      });

      room.onPeerLeave(({ peerId }) => {
        this.nostrStreams.delete(peerId);
        this.nostrVideoStreams.delete(peerId);
        this.onStreamChange(`nostr:${peerId}`, null);
        this.onVideoStreamChange(`nostr:${peerId}`, null);
        const opId = this.nostrPeerToOperator.get(peerId);
        if (opId) {
          this.nostrPeerToOperator.delete(peerId);
          // Only delete if not also connected locally
          if (!this.localPeers.has(opId)) {
            this.operators.delete(opId);
            this.emitOperators();
          }
        }
        this.emitStats();
      });

      room.onPeerStream((stream, { peerId }) => {
        if (stream.getAudioTracks().length > 0) {
          this.nostrStreams.set(peerId, stream);
          this.onStreamChange(`nostr:${peerId}`, stream);
        }
        if (stream.getVideoTracks().length > 0) {
          this.nostrVideoStreams.set(peerId, stream);
          this.onVideoStreamChange(`nostr:${peerId}`, stream);
          for (const track of stream.getVideoTracks()) {
            track.onended = () => {
              if (this.nostrVideoStreams.get(peerId) === stream) {
                this.nostrVideoStreams.delete(peerId);
                this.onVideoStreamChange(`nostr:${peerId}`, null);
              }
            };
          }
        }
      });

      room.onError(() => {
        this.emitStats();
      });

      if (this.outboundStream) {
        room.addStream(this.outboundStream).catch(() => {});
      }
      if (this.outboundVideoStream) {
        room.addStream(this.outboundVideoStream).catch(() => {});
      }
    } catch {
      // Nostr relays may be unavailable in offline environments; BroadcastChannel & manual P2P remain active
    }
  }

  private initBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel(this.meshConfig.broadcastChannelName);
    this.bc = bc;

    bc.onmessage = async (event: MessageEvent<BcSignalMessage>) => {
      const msg = event.data;
      if (!msg || msg.from === this.operatorId) return;

      if (msg.type === 'hello') {
        this.ingestBeacon(msg.beacon, msg.from, 'local-webrtc', true);
        // Deterministic initiator avoids glare
        if (this.operatorId > msg.from && !this.localPeers.has(msg.from)) {
          await this.initiateLocalPeer(msg.from);
        }
      } else if (msg.type === 'beacon') {
        this.ingestBeacon(msg.beacon, msg.from, 'local-webrtc', true);
        if (!this.localPeers.has(msg.from) && this.operatorId > msg.from) {
          await this.initiateLocalPeer(msg.from);
        }
      } else if (msg.type === 'offer' && msg.to === this.operatorId) {
        await this.handleLocalOffer(msg.from, msg.sdp);
      } else if (msg.type === 'answer' && msg.to === this.operatorId) {
        const pc = this.localPeers.get(msg.from);
        if (pc && pc.signalingState !== 'stable') {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp)).catch(() => {});
        }
      } else if (msg.type === 'ice' && msg.to === this.operatorId) {
        const pc = this.localPeers.get(msg.from);
        if (pc) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        }
      } else if (msg.type === 'bye') {
        const pc = this.localPeers.get(msg.from);
        if (pc) {
          pc.close();
          this.localPeers.delete(msg.from);
        }
        this.localStreams.delete(msg.from);
        this.localVideoStreams.delete(msg.from);
        this.onStreamChange(`local:${msg.from}`, null);
        this.onVideoStreamChange(`local:${msg.from}`, null);
        this.operators.delete(msg.from);
        this.emitOperators();
        this.emitStats();
      }
    };

    bc.postMessage({
      type: 'hello',
      from: this.operatorId,
      beacon: this.buildBeacon(),
    } satisfies BcSignalMessage);
  }

  private createLocalPc(remoteOpId: string): RTCPeerConnection {
    const pc = new RTCPeerConnection({ iceServers: this.meshConfig.iceServers });
    this.localPeers.set(remoteOpId, pc);

    if (this.outboundStream) {
      this.attachTracksToPc(pc, this.outboundStream);
    }
    if (this.outboundVideoStream) {
      this.attachTracksToPc(pc, this.outboundVideoStream);
    }

    pc.onicecandidate = (e) => {
      if (e.candidate && this.bc) {
        this.bc.postMessage({
          type: 'ice',
          from: this.operatorId,
          to: remoteOpId,
          candidate: e.candidate.toJSON(),
        } satisfies BcSignalMessage);
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      if (e.track.kind === 'audio') {
        this.localStreams.set(remoteOpId, stream);
        this.onStreamChange(`local:${remoteOpId}`, stream);
      } else if (e.track.kind === 'video') {
        const vidStream = new MediaStream([e.track]);
        this.localVideoStreams.set(remoteOpId, vidStream);
        this.onVideoStreamChange(`local:${remoteOpId}`, vidStream);
        e.track.onended = () => {
          this.localVideoStreams.delete(remoteOpId);
          this.onVideoStreamChange(`local:${remoteOpId}`, null);
        };
      }
      this.emitStats();
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.localPeers.delete(remoteOpId);
        this.localStreams.delete(remoteOpId);
        this.localVideoStreams.delete(remoteOpId);
        this.onStreamChange(`local:${remoteOpId}`, null);
        this.onVideoStreamChange(`local:${remoteOpId}`, null);
        this.emitStats();
      }
    };

    return pc;
  }

  private async initiateLocalPeer(remoteOpId: string): Promise<void> {
    const pc = this.createLocalPc(remoteOpId);
    const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await pc.setLocalDescription(offer);
    this.bc?.postMessage({
      type: 'offer',
      from: this.operatorId,
      to: remoteOpId,
      sdp: pc.localDescription!.toJSON(),
    } satisfies BcSignalMessage);
  }

  private async handleLocalOffer(remoteOpId: string, sdp: RTCSessionDescriptionInit): Promise<void> {
    let pc = this.localPeers.get(remoteOpId);
    if (!pc || pc.connectionState === 'closed' || pc.connectionState === 'failed') {
      if (pc) pc.close();
      pc = this.createLocalPc(remoteOpId);
    }
    await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    this.bc?.postMessage({
      type: 'answer',
      from: this.operatorId,
      to: remoteOpId,
      sdp: pc.localDescription!.toJSON(),
    } satisfies BcSignalMessage);
  }

  /** Serverless airgapped P2P fallback: generate copyable base64 SDP offer */
  public async createManualOffer(): Promise<{ sessionId: string; code: string }> {
    const sessionId = Math.random().toString(36).slice(2, 8);
    const pc = new RTCPeerConnection({ iceServers: this.meshConfig.iceServers });
    this.manualPeers.set(sessionId, pc);

    if (this.outboundStream) {
      this.attachTracksToPc(pc, this.outboundStream);
    }
    if (this.outboundVideoStream) {
      this.attachTracksToPc(pc, this.outboundVideoStream);
    }

    const dc = pc.createDataChannel('radio-beacon');
    this.wireManualDc(sessionId, dc);

    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      if (e.track.kind === 'audio') {
        this.onStreamChange(`manual:${sessionId}`, stream);
      } else if (e.track.kind === 'video') {
        const vid = new MediaStream([e.track]);
        this.manualVideoStreams.set(sessionId, vid);
        this.onVideoStreamChange(`manual:${sessionId}`, vid);
      }
    };

    const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await pc.setLocalDescription(offer);
    await this.waitIceComplete(pc);

    const payload = JSON.stringify({
      sessionId,
      sdp: pc.localDescription,
      beacon: this.buildBeacon(),
    });
    return { sessionId, code: btoa(unescape(encodeURIComponent(payload))) };
  }

  public async acceptManualOfferAndCreateAnswer(offerCode: string): Promise<string> {
    const decoded = JSON.parse(decodeURIComponent(escape(atob(offerCode.trim()))));
    const sessionId: string = decoded.sessionId || Math.random().toString(36).slice(2, 8);
    const pc = new RTCPeerConnection({ iceServers: this.meshConfig.iceServers });
    this.manualPeers.set(sessionId, pc);

    if (this.outboundStream) {
      this.attachTracksToPc(pc, this.outboundStream);
    }
    if (this.outboundVideoStream) {
      this.attachTracksToPc(pc, this.outboundVideoStream);
    }

    pc.ondatachannel = (ev) => this.wireManualDc(sessionId, ev.channel);
    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      if (e.track.kind === 'audio') {
        this.onStreamChange(`manual:${sessionId}`, stream);
      } else if (e.track.kind === 'video') {
        const vid = new MediaStream([e.track]);
        this.manualVideoStreams.set(sessionId, vid);
        this.onVideoStreamChange(`manual:${sessionId}`, vid);
      }
    };

    if (decoded.beacon) {
      this.ingestBeacon(decoded.beacon, `manual:${sessionId}`, 'local-webrtc', true);
    }

    await pc.setRemoteDescription(new RTCSessionDescription(decoded.sdp));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitIceComplete(pc);

    const payload = JSON.stringify({
      sessionId,
      sdp: pc.localDescription,
      beacon: this.buildBeacon(),
    });
    return btoa(unescape(encodeURIComponent(payload)));
  }

  public async acceptManualAnswer(answerCode: string): Promise<void> {
    const decoded = JSON.parse(decodeURIComponent(escape(atob(answerCode.trim()))));
    const pc = this.manualPeers.get(decoded.sessionId);
    if (!pc) throw new Error('No active connection offer found.');
    if (decoded.beacon) {
      this.ingestBeacon(decoded.beacon, `manual:${decoded.sessionId}`, 'local-webrtc', true);
    }
    await pc.setRemoteDescription(new RTCSessionDescription(decoded.sdp));
  }

  private wireManualDc(sessionId: string, dc: RTCDataChannel): void {
    this.manualDataChannels.set(sessionId, dc);
    dc.onopen = () => {
      dc.send(JSON.stringify({ type: 'beacon', beacon: this.buildBeacon() }));
      this.emitStats();
    };
    dc.onmessage = async (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'beacon' && msg.beacon) {
          this.ingestBeacon(msg.beacon, `manual:${sessionId}`, 'local-webrtc', true);
        } else if (msg.type === 'reoffer' && msg.sdp) {
          const pc = this.manualPeers.get(sessionId);
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            dc.send(JSON.stringify({ type: 'reanswer', sdp: pc.localDescription }));
          }
        } else if (msg.type === 'reanswer' && msg.sdp) {
          const pc = this.manualPeers.get(sessionId);
          if (pc && pc.signalingState !== 'stable') {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          }
        }
      } catch {
        // ignore
      }
    };
  }

  private waitIceComplete(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const timeout = window.setTimeout(resolve, 2200);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          window.clearTimeout(timeout);
          resolve();
        }
      };
    });
  }

  public getStreamKeyForOperator(op: RemoteOperator): string {
    if (this.localStreams.has(op.operatorId)) {
      return `local:${op.operatorId}`;
    }
    if (op.peerId.startsWith('manual:')) {
      return op.peerId;
    }
    return `nostr:${op.peerId}`;
  }

  public getStreamForOperator(op: RemoteOperator): MediaStream | null {
    if (this.localStreams.has(op.operatorId)) {
      return this.localStreams.get(op.operatorId) ?? null;
    }
    return this.nostrStreams.get(op.peerId) ?? null;
  }

  public getVideoStreamForOperator(op: RemoteOperator): MediaStream | null {
    if (this.localVideoStreams.has(op.operatorId)) {
      return this.localVideoStreams.get(op.operatorId) ?? null;
    }
    if (op.peerId.startsWith('manual:')) {
      const sessionId = op.peerId.slice('manual:'.length);
      return this.manualVideoStreams.get(sessionId) ?? null;
    }
    return this.nostrVideoStreams.get(op.peerId) ?? null;
  }

  private emitOperators(): void {
    this.onOperatorsChange(Array.from(this.operators.values()));
  }

  private emitStats(): void {
    let relaysTotal = this.meshConfig.relayUrls.length;
    let relaysConnected = 0;
    try {
      const sockets = getRelaySockets();
      const values = Object.values(sockets);
      if (values.length > 0) {
        relaysTotal = values.length;
        relaysConnected = values.filter((ws) => ws && ws.readyState === WebSocket.OPEN).length;
      }
    } catch {
      // ignore
    }

    const nostrPeerCount = this.room ? Object.keys(this.room.getPeers()).length : 0;
    const directPeers = Math.max(nostrPeerCount, this.localPeers.size) + this.manualPeers.size;

    this.onStatsChange({
      relaysTotal,
      relaysConnected,
      directPeers,
      knownOperators: this.operators.size,
      localBridgeActive: Boolean(this.bc),
    });
  }
}
