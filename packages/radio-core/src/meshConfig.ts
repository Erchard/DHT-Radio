/** Injectable mesh / ICE settings — apps choose free vs commercial rooms. */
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
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.snort.social',
  'wss://relay.primal.net',
];

export const FREE_MESH_CONFIG: MeshConfig = {
  appId: 'kv84-dht-radio-v1',
  roomId: 'ether-global-mesh',
  broadcastChannelName: 'axycode-dht-local-v1',
  relayUrls: SHARED_RELAY_URLS,
  iceServers: SHARED_ICE_SERVERS,
};

/** Isolated commercial mesh — must never share appId/room with free. */
export const COMMERCIAL_MESH_CONFIG: MeshConfig = {
  appId: 'axycode-commercial-radio-v1',
  roomId: 'commercial-moderated-mesh',
  broadcastChannelName: 'axycode-commercial-local-v1',
  relayUrls: SHARED_RELAY_URLS,
  iceServers: SHARED_ICE_SERVERS,
};
