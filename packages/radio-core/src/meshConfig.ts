/** Injectable mesh / ICE settings — Free and Pro share one on-air room. */
export interface MeshConfig {
  appId: string;
  roomId: string;
  broadcastChannelName: string;
  relayUrls: string[];
  iceServers: RTCIceServer[];
}

/** Shared coturn + public STUN used by both products (media only, not signaling). */
export const SHARED_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      'stun:axygate.com:3478',
      'turn:axygate.com:3478?transport=udp',
      'turn:axygate.com:3478?transport=tcp',
      'turns:axygate.com:5349?transport=tcp',
    ],
    username: 'axycode',
    credential: '32496a89b164e8c3550d3681',
  },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export const SHARED_RELAY_URLS = [
  // First-party signaling relay (fastest path when healthy).
  'wss://axygate.com/nostr',
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.snort.social',
  'wss://relay.primal.net',
];

/** One shared on-air mesh for Free + Pro (same room, same operators). */
export const SHARED_MESH_CONFIG: MeshConfig = {
  appId: 'kv84-dht-radio-v1',
  roomId: 'ether-global-mesh',
  broadcastChannelName: 'axycode-dht-local-v1',
  relayUrls: SHARED_RELAY_URLS,
  iceServers: SHARED_ICE_SERVERS,
};

export const FREE_MESH_CONFIG: MeshConfig = SHARED_MESH_CONFIG;

/** Pro UI / policy overlay — same RF mesh as Free. */
export const COMMERCIAL_MESH_CONFIG: MeshConfig = SHARED_MESH_CONFIG;
