/** Valid ICE URL schemes; a malformed URL makes `new RTCPeerConnection()` throw. */
const ICE_URL_RE = /^(stun|turn|turns):[^\s]+$/i;

/**
 * Default ICE servers for direct peer-to-peer calls: public STUN. Optional
 * TURN relay credentials (Convex deployment env) are minted server-side by
 * `signaling.getTurnCredentials` and merged into the room config per call.
 */
export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

/**
 * Drops malformed ICE server URLs (typos, missing `stun:`/`turn:` scheme) so a
 * bad value — including one supplied by a deployment's TURN env vars — can
 * never crash RTCPeerConnection construction and take down the call view.
 */
export function sanitizeIceServers(iceServers: RTCIceServer[]): RTCIceServer[] {
  const valid: RTCIceServer[] = [];
  for (const server of iceServers) {
    const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
    const good = urls.filter((url) => ICE_URL_RE.test(url));
    if (good.length === 0) {
      console.warn('[webrtc] skipping invalid ICE server entry', server.urls);
      continue;
    }
    if (good.length === urls.length) {
      valid.push(server);
      continue;
    }
    valid.push({ ...server, urls: good.length === 1 ? good[0] : good });
  }
  return valid;
}
