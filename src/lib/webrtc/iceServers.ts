/**
 * ICE servers used before the deployment returns its own list.
 *
 * WryxHub is STUN-only out of the box. TURN is optional: when the Convex
 * deployment has `TURN_SECRET`/`TURN_DOMAIN`, `signaling.getTurnCredentials`
 * mints short-lived credentials server-side and `getWebRTCConfig` swaps them in
 * for these public STUN servers. No TURN secret is ever shipped to the browser.
 */
export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];
