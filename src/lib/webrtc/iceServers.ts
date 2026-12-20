/**
 * ICE servers for direct peer-to-peer calls. WryxHub connects browsers
 * directly with public STUN; no relay (TURN) server or credential is involved.
 */
export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];
