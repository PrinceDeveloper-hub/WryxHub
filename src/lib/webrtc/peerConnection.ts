import { DEFAULT_ICE_SERVERS, sanitizeIceServers } from './iceServers';

/**
 * Creates an RTCPeerConnection with the given ICE servers.
 *
 * One connection is created per remote participant (P2P mesh). Screen shares
 * reuse the existing video sender via `replaceTrack`, so a share never needs a
 * second peer connection. Malformed ICE URLs are dropped instead of throwing —
 * an invalid URL would reject the whole config and crash the call view.
 */
export function createPeerConnection(
  iceServers: RTCIceServer[] = DEFAULT_ICE_SERVERS
): RTCPeerConnection {
  const sanitized = sanitizeIceServers(iceServers);
  return new RTCPeerConnection({
    iceServers: sanitized.length > 0 ? sanitized : DEFAULT_ICE_SERVERS,
    iceTransportPolicy: 'all',
    bundlePolicy: 'max-bundle',
    rtcpMuxPolicy: 'require',
    // Gather a few candidates before the offer so direct connections start
    // faster even on networks where STUN replies are slow.
    iceCandidatePoolSize: 4,
  });
}
