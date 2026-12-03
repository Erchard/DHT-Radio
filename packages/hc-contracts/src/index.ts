/** Shared HC domain contracts (OpenAPI-aligned DTOs). Free radio must not import this for mesh logic. */

export type SpaceVisibility = 'Open' | 'Private' | 'Premium';

export type FloorState =
  | 'DISCONNECTED'
  | 'LISTENING'
  | 'QUEUED'
  | 'OFFERED'
  | 'REQUESTING'
  | 'GRANTING'
  | 'SPEAKING'
  | 'REVOKING';

export type MediaMode = 'voice' | 'video_voice';

export interface SpaceDto {
  id: string;
  spaceId: string;
  name: string;
  type: SpaceVisibility;
  count: number;
  description?: string;
}

export interface FloorSnapshot {
  spaceId: string;
  state: FloorState;
  epoch: number;
  holderId: string | null;
  holderHandle: string | null;
  mode: MediaMode | null;
  leaseExpiresAt: string | null;
  queueLength: number;
}

export interface MembershipSession {
  membershipId: string;
  spaceUuid: string;
  userId: string;
  handle: string;
  role: 'member' | 'moderator' | 'owner';
  canPublish: boolean;
}

export interface UserProfile {
  userId: string;
  handle: string;
  displayName: string;
  ageVerified: boolean;
  status: 'ACTIVE' | 'RESTRICTED' | 'SUSPENDED';
}

export interface ReportCase {
  id: string;
  targetUserId: string;
  spaceId: string;
  reason: string;
  status: 'open' | 'reviewing' | 'closed';
  createdAt: string;
}

export interface Entitlement {
  productId: 'FREE' | 'PLUS' | 'PRO';
  status: 'active' | 'expired' | 'none';
  videoMaxHeight: 480 | 720 | 1080;
  privateSpaceLimit: number;
}

export interface SpaceIdListing {
  spaceId: string;
  tier: 'Standard' | 'Select' | 'Premium' | 'Elite' | 'Exclusive' | 'Legendary';
  priceUsd: number;
  available: boolean;
}

export const DEFAULT_SPACES: SpaceDto[] = [
  { id: 'sp-0144', spaceId: '0144', name: 'Global Commons', type: 'Open', count: 24 },
  { id: 'sp-0888', spaceId: '0888', name: 'Private Circle', type: 'Private', count: 8 },
  { id: 'sp-7777', spaceId: '7777', name: 'Quantum Sessions', type: 'Premium', count: 16 },
  { id: 'sp-2048', spaceId: '2048', name: 'Future Society', type: 'Open', count: 12 },
  { id: 'sp-2026', spaceId: '2026', name: 'Creative Minds', type: 'Open', count: 6 },
];

export const SPACE_ID_MARKET_DEMO: SpaceIdListing[] = [
  { spaceId: '0001', tier: 'Legendary', priceUsd: 9999, available: true },
  { spaceId: '0088', tier: 'Exclusive', priceUsd: 1499, available: true },
  { spaceId: '9999', tier: 'Premium', priceUsd: 99, available: true },
];
