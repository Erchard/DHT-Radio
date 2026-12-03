import type { MediaDecision, ProductPolicy } from '@axycode/policy-ports';
import { createSessionOperatorId } from '@axycode/policy-ports';
import { generateDefaultCallsign, type RemoteOperator } from '@axycode/radio-types';

const BLOCKLIST_KEY = 'axycode_pro_blocklist_v1';
const REPORT_LOG_KEY = 'axycode_pro_reports_v1';

function readBlocklist(): Set<string> {
  try {
    const raw = localStorage.getItem(BLOCKLIST_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function writeBlocklist(ids: Set<string>): void {
  localStorage.setItem(BLOCKLIST_KEY, JSON.stringify([...ids]));
}

/**
 * Commercial moderation adapters live only in apps/commercial.
 * They must never be imported by packages/radio-core or apps/free.
 */
export function createModeratedPolicy(options: {
  operatorIdStorageKey: string;
  callsignStorageKey: string;
}): ProductPolicy {
  let callsign =
    localStorage.getItem(options.callsignStorageKey) || `PRO${generateDefaultCallsign().slice(3)}`;
  const operatorId = createSessionOperatorId(options.operatorIdStorageKey);
  const blocklist = readBlocklist();

  const isBlocked = (idOrCall: string): boolean => {
    const needle = idOrCall.trim().toUpperCase();
    for (const entry of blocklist) {
      if (entry.toUpperCase() === needle) return true;
    }
    return false;
  };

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
      allowTransmit: (): MediaDecision => {
        // Placeholder for account / license checks — deny only if self-blocked (ops test).
        return isBlocked(operatorId) || isBlocked(callsign) ? 'deny' : 'allow';
      },
      allowRemoteStream: ({ operatorId: remoteId, callsign: remoteCs }): MediaDecision => {
        return isBlocked(remoteId) || isBlocked(remoteCs) ? 'deny' : 'allow';
      },
    },
    discovery: {
      filterOperators: (operators: RemoteOperator[]) =>
        operators.filter((op) => !isBlocked(op.operatorId) && !isBlocked(op.callsign)),
    },
    report: {
      reportOperator: (targetId, reason) => {
        blocklist.add(targetId);
        writeBlocklist(blocklist);
        try {
          const prev = JSON.parse(localStorage.getItem(REPORT_LOG_KEY) || '[]');
          const next = Array.isArray(prev) ? prev : [];
          next.push({ targetId, reason, ts: Date.now() });
          localStorage.setItem(REPORT_LOG_KEY, JSON.stringify(next.slice(-100)));
        } catch {
          // ignore
        }
      },
    },
  };
}
