import type { RemoteOperator } from '@axycode/radio-types';
import { generateDefaultCallsign } from '@axycode/radio-types';

/** Whether local TX or a remote media stream may proceed. */
export type MediaDecision = 'allow' | 'deny';

export interface IdentityPort {
  /** Stable session operator id (UUID). */
  getOperatorId(): string;
  getCallsign(): string;
  setCallsign(callsign: string): void;
}

export interface MediaGatePort {
  /** Gate before local PTT / microphone TX. */
  allowTransmit(): MediaDecision | Promise<MediaDecision>;
  /** Gate before attaching a remote peer MediaStream to the RX bus. */
  allowRemoteStream(meta: {
    operatorId: string;
    callsign: string;
    peerKey: string;
  }): MediaDecision | Promise<MediaDecision>;
}

export interface DiscoveryPort {
  /** Filter or curate the live operator roster before UI / audio sync. */
  filterOperators(operators: RemoteOperator[]): RemoteOperator[];
}

export interface ReportPort {
  reportOperator(operatorId: string, reason: string): void;
}

/** Product policy bundle injected by each app shell — never by radio-core defaults. */
export interface ProductPolicy {
  identity: IdentityPort;
  mediaGate: MediaGatePort;
  discovery: DiscoveryPort;
  report: ReportPort;
}

export function createSessionOperatorId(storageKey: string): string {
  const existing = sessionStorage.getItem(storageKey);
  if (existing) return existing;
  const fresh =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  sessionStorage.setItem(storageKey, fresh);
  return fresh;
}

/** Anonymous pass-through policy used by the free product. */
export function createNullPolicy(options: {
  operatorIdStorageKey: string;
  callsignStorageKey: string;
}): ProductPolicy {
  let callsign =
    localStorage.getItem(options.callsignStorageKey) || generateDefaultCallsign();
  const operatorId = createSessionOperatorId(options.operatorIdStorageKey);

  return {
    identity: {
      getOperatorId: () => operatorId,
      getCallsign: () => callsign,
      setCallsign: (next) => {
        callsign = next;
        localStorage.setItem(options.callsignStorageKey, next);
      },
    },
    mediaGate: {
      allowTransmit: () => 'allow',
      allowRemoteStream: () => 'allow',
    },
    discovery: {
      filterOperators: (ops) => ops,
    },
    report: {
      reportOperator: () => {
        /* free mesh has no moderation plane */
      },
    },
  };
}
