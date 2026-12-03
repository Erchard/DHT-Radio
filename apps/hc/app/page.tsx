'use client';

import { useMemo, useState } from 'react';
import { HcShell, type HcApi } from '@axycode/hc-ui';
import {
  DEFAULT_SPACES,
  SPACE_ID_MARKET_DEMO,
  type MediaMode,
} from '@axycode/hc-contracts';

const API_BASE = process.env.NEXT_PUBLIC_HC_API_BASE || '';

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T | null> {
  if (!API_BASE) return null;
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
      credentials: 'include',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default function Page() {
  const [ageConfirmed, setAgeConfirmed] = useState(false);

  const api = useMemo<Partial<HcApi>>(
    () => ({
      listSpaces: async () => {
        const remote = await apiFetch<{ spaces: typeof DEFAULT_SPACES }>('/api/v1/spaces');
        return remote?.spaces?.length ? remote.spaces : DEFAULT_SPACES;
      },
      requestFloor: async (spaceId: string, mode: MediaMode) => {
        const remote = await apiFetch<{ granted: boolean; reason?: string }>(
          `/api/v1/spaces/${spaceId}/floor/request`,
          { method: 'POST', body: JSON.stringify({ mode }) }
        );
        if (remote) return remote;
        return { granted: true };
      },
      releaseFloor: async (spaceId: string) => {
        await apiFetch(`/api/v1/spaces/${spaceId}/floor/release`, { method: 'POST', body: '{}' });
      },
      createReport: async (input) => {
        await apiFetch('/api/v1/reports', { method: 'POST', body: JSON.stringify(input) });
      },
      getEntitlement: async () => {
        const remote = await apiFetch<{ productId: string; videoMaxHeight: number }>(
          '/api/v1/me/entitlement'
        );
        return remote || { productId: 'FREE', videoMaxHeight: 480 };
      },
      listMarketplace: async () => {
        const remote = await apiFetch<{ listings: typeof SPACE_ID_MARKET_DEMO }>(
          '/api/v1/marketplace/space-ids'
        );
        return remote?.listings || SPACE_ID_MARKET_DEMO;
      },
    }),
    []
  );

  return (
    <HcShell
      api={api}
      ageGateRequired={!ageConfirmed}
      onAgeConfirmed={() => setAgeConfirmed(true)}
      handle="AXY_USER"
    />
  );
}
