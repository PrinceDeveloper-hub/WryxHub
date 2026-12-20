import { DEFAULT_ICE_SERVERS } from './iceServers';

/**
 * Creates an RTCPeerConnection with the given ICE servers.
 *
 * One connection is created per remote participant (P2P mesh). Screen shares
 * reuse the existing video sender via `replaceTrack`, so a share never needs a
 * second peer connection.
 */
export function createPeerConnection(
  iceServers: RTCIceServer[] = DEFAULT_ICE_SERVERS
): RTCPeerConnection {
  return new RTCPeerConnection({
    iceServers,
    iceTransportPolicy: 'all',
    bundlePolicy: 'max-bundle',
    rtcpMuxPolicy: 'require',
    // Gather a few candidates before the offer so direct connections start
    // faster even on networks where STUN replies are slow.
    iceCandidatePoolSize: 4,
  });
}
