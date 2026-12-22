import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPeerConnection } from '@/lib/webrtc/peerConnection';
import { resolveParticipant } from '../../shared/participantResolver';
import { audioDirectionsFromSdp } from '@/utils/callMedia';
import {
  acknowledgeSignals,
  sendAnswer,
  sendHangup,
  sendIceCandidate,
  sendMediaUpdate,
  sendOffer,
  sendReady,
  watchPendingSignals,
  type CallerIdentity,
  type PendingSignal,
} from '@/lib/webrtc/signaling';

/**
 * Native browser WebRTC mesh for small calls.
 *
 * - One RTCPeerConnection per remote participant (configurable limit enforced
 *   server-side by `convex/calls.ts`; the UI never claims SFU-scale rooms).
 * - SDP/ICE travel through Convex (`callSignals`) and are addressed to
 *   callParticipants row ids; media never leaves the peers.
 * - A `ready` signal handshake makes sure both sides captured media before the
 *   deterministic offerer sends an offer, which avoids one-sided SDP.
 */

export type MediaConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'failed';

/** Voice-processing constraints requested for every call mic capture. */
const AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

/**
 * Resolution/frame-rate preset chosen in the party/meeting dialog. It is only a
 * capture hint: the browser and the physical camera still decide the track.
 */
function preferredVideoConstraints(): MediaTrackConstraints {
  try {
    const preset = window.localStorage.getItem('wryxhub_call_quality') ?? '';
    const height = preset.includes('1440') ? 1440 : 1080;
    return {
      width: { ideal: Math.round((height * 16) / 9) },
      height: { ideal: height },
      frameRate: { ideal: 60 },
    };
  } catch {
    return { width: { ideal: 1920 }, height: { ideal: 1080 } };
  }
}

export interface WebRTCPeerInfo {
  id: string;
  name: string;
  email?: string;
  status?: 'invited' | 'joined' | 'left' | 'declined';
  isMuted?: boolean;
  isCameraOn?: boolean;
  isScreenSharing?: boolean;
}

export interface UseWebRTCOptions {
  clientKey: string;
  self: CallerIdentity;
  kind: 'voice' | 'video';
  participants: WebRTCPeerInfo[];
  active: boolean;
  iceServers: RTCIceServer[];
  /** Participant row id resolved by the server for this caller. */
  selfId?: string | null;
  startWithAudioMuted?: boolean;
  startWithVideoMuted?: boolean;
  onError?: (message: string) => void;
  onConnectionStateChange?: (state: MediaConnectionState) => void;
}

export interface ConnectionQuality {
  rtt: number;
  jitter: number;
  packetLoss: number;
}

export interface UseWebRTCReturn {
  connectionState: MediaConnectionState;
  isConnected: boolean;
  isMediaReady: boolean;
  selfId: string | null;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  remoteStreams: Map<string, MediaStream>;
  trackState: {
    audioEnabled: boolean;
    videoEnabled: boolean;
    screenSharing: boolean;
  };
  start: () => Promise<void>;
  stop: () => Promise<void>;
  toggleAudio: () => Promise<boolean>;
  toggleVideo: () => Promise<boolean>;
  startScreenShare: () => Promise<boolean>;
  stopScreenShare: () => Promise<boolean>;
  switchDevice: (kind: 'audio' | 'video', deviceId: string) => Promise<void>;
  getConnectionQuality: () => Promise<ConnectionQuality | null>;
}

interface PeerState {
  pc: RTCPeerConnection;
  remoteId: string;
  remoteName: string;
  polite: boolean;
  offerSent: boolean;
  readySent: boolean;
  remoteReady: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  queuedCandidates: RTCIceCandidateInit[];
  remoteStream: MediaStream;
  audioSender: RTCRtpSender | null;
  videoSender: RTCRtpSender | null;
  reconnectTimer: number | null;
  /** Initial ready/offer handshake finished; later changes renegotiate. */
  hasNegotiated: boolean;
  /** A media change needs a new offer once signaling is stable again. */
  renegotiatePending: boolean;
}

function describeTransceivers(pc: RTCPeerConnection) {
  return pc.getTransceivers().map((transceiver) => {
    const senderTrack = transceiver.sender.track;
    const receiverTrack = transceiver.receiver.track;
    return {
      mid: transceiver.mid,
      kind: receiverTrack?.kind ?? senderTrack?.kind ?? 'unknown',
      direction: transceiver.direction,
      currentDirection: transceiver.currentDirection,
      senderTrack: senderTrack
        ? {
            readyState: senderTrack.readyState,
            enabled: senderTrack.enabled,
            muted: senderTrack.muted,
          }
        : null,
      receiverTrack: receiverTrack
        ? {
            readyState: receiverTrack.readyState,
            muted: receiverTrack.muted,
          }
        : null,
    };
  });
}

function logPeerTransceivers(
  peerName: string,
  stage: string,
  pc: RTCPeerConnection
) {
  console.log(
    '[webrtc] transceivers',
    peerName,
    stage,
    JSON.stringify(describeTransceivers(pc))
  );
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      return 'Camera or microphone permission was denied.';
    }
    if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') {
      return 'No matching microphone or camera was found.';
    }
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export function useWebRTC(options: UseWebRTCOptions): UseWebRTCReturn {
  const [connectionState, setConnectionState] = useState<MediaConnectionState>('idle');
  const [isMediaReady, setIsMediaReady] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map());
  const [trackState, setTrackState] = useState({
    audioEnabled: true,
    videoEnabled: false,
    screenSharing: false,
  });

  const optionsRef = useRef(options);
  optionsRef.current = options;
  const participantsRef = useRef(options.participants);
  participantsRef.current = options.participants;
  const clientKeyRef = useRef(options.clientKey);
  clientKeyRef.current = options.clientKey;

  const peersRef = useRef<Map<string, PeerState>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const micTrackRef = useRef<MediaStreamTrack | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const startedRef = useRef(false);
  const startingRef = useRef<Promise<void> | null>(null);
  const generationRef = useRef(0);
  const mountedRef = useRef(true);
  const processedSignalsRef = useRef<Set<string>>(new Set());
  // Signals whose sender was not yet in the roster. They stay unacknowledged
  // and are replayed from here as soon as the participant row appears.
  const deferredSignalsRef = useRef<PendingSignal[]>([]);
  const signalHandlerRef = useRef<(signals: PendingSignal[]) => void>(() => {});
  const aggregateStateRef = useRef<MediaConnectionState>('idle');
  const stopScreenShareRef = useRef<() => Promise<boolean>>(async () => false);
  const diagnosticsPrevRef = useRef<
    Map<
      string,
      {
        sentPackets: number;
        receivedPackets: number;
        sentEnergy: number;
        receivedEnergy: number;
      }
    >
  >(new Map());
  const selfIdRef = useRef<string | null>(null);

  // The server resolves selfId with the shared participant resolver. The same
  // resolver is used here only as a fallback when no server id is supplied.
  const selfParticipant = useMemo(() => {
    if (options.selfId) {
      const byId = options.participants.find(
        (person) => person.id === options.selfId
      );
      if (byId) return byId;
    }
    return resolveParticipant(options.participants, options.self);
  }, [options.participants, options.self, options.selfId]);
  const selfId = options.selfId ?? selfParticipant?.id ?? null;
  selfIdRef.current = selfId;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const notifyError = useCallback((message: string) => {
    optionsRef.current.onError?.(message);
  }, []);

  const publishState = useCallback((state: MediaConnectionState) => {
    if (aggregateStateRef.current === state) return;
    aggregateStateRef.current = state;
    if (mountedRef.current) setConnectionState(state);
    optionsRef.current.onConnectionStateChange?.(state);
  }, []);

  const publishRemoteStream = useCallback((remoteId: string, stream: MediaStream) => {
    if (!mountedRef.current) return;
    setRemoteStreams((prev) => {
      if (prev.get(remoteId) === stream) return prev;
      const next = new Map(prev);
      next.set(remoteId, stream);
      return next;
    });
  }, []);

  const removeRemoteStream = useCallback((remoteId: string) => {
    if (!mountedRef.current) return;
    setRemoteStreams((prev) => {
      if (!prev.has(remoteId)) return prev;
      const next = new Map(prev);
      next.delete(remoteId);
      return next;
    });
  }, []);

  const refreshAggregate = useCallback(() => {
    if (!startedRef.current) {
      publishState('idle');
      return;
    }
    const peers = Array.from(peersRef.current.values());
    if (peers.length === 0) {
      publishState('connecting');
      return;
    }
    if (peers.some((peer) => peer.pc.connectionState === 'connected')) {
      publishState('connected');
      return;
    }
    if (
      peers.every(
        (peer) =>
          peer.pc.connectionState === 'failed' ||
          peer.pc.connectionState === 'closed'
      )
    ) {
      publishState('failed');
      return;
    }
    if (peers.some((peer) => peer.pc.connectionState === 'disconnected')) {
      publishState('disconnected');
      return;
    }
    publishState('connecting');
  }, [publishState]);

  const closePeer = useCallback((peer: PeerState) => {
    if (peer.reconnectTimer !== null) {
      window.clearTimeout(peer.reconnectTimer);
      peer.reconnectTimer = null;
    }
    peer.pc.onicecandidate = null;
    peer.pc.ontrack = null;
    peer.pc.onconnectionstatechange = null;
    peer.pc.oniceconnectionstatechange = null;
    peer.pc.onnegotiationneeded = null;
    try {
      peer.pc.close();
    } catch {
      // Already closed.
    }
    peer.remoteStream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Track already ended.
      }
    });
    peer.queuedCandidates = [];
  }, []);

  const flushCandidates = useCallback(async (peer: PeerState) => {
    const queued = peer.queuedCandidates;
    peer.queuedCandidates = [];
    for (const candidate of queued) {
      try {
        await peer.pc.addIceCandidate(candidate);
      } catch {
        // A candidate from an older negotiation can be safely dropped.
      }
    }
  }, []);

  const createAndSendOffer = useCallback(
    async (peer: PeerState, force = false) => {
      if (!startedRef.current || peer.makingOffer) return;
      if (peer.pc.signalingState !== 'stable') return;
      if (!force && peer.offerSent) return;
      peer.makingOffer = true;
      try {
        const offer = await peer.pc.createOffer();
        await peer.pc.setLocalDescription(offer);
        console.log(
          '[webrtc] local offer audio directions',
          peer.remoteName,
          audioDirectionsFromSdp(peer.pc.localDescription?.sdp ?? offer.sdp)
        );
        logPeerTransceivers(peer.remoteName, 'after local offer', peer.pc);
        // Mark the handshake complete only after the offer is durably on the
        // wire. Flipping these before the send would blacklist the peer if the
        // call is momentarily unreachable, leaving it stuck at
        // "have-local-offer" with no retry.
        await sendOffer(
          clientKeyRef.current,
          peer.remoteId,
          peer.pc.localDescription ?? offer,
          optionsRef.current.self
        );
        peer.offerSent = true;
        peer.hasNegotiated = true;
        peer.renegotiatePending = false;
      } catch (error) {
        peer.offerSent = false;
        notifyError(errorMessage(error, 'Could not start the peer connection.'));
      } finally {
        peer.makingOffer = false;
      }
    },
    [notifyError]
  );

  const requestNegotiation = useCallback(
    async (peer: PeerState) => {
      if (!startedRef.current) return;
      if (peer.pc.signalingState !== 'stable') {
        // Never drop a media change made while a negotiation is in flight;
        // retry from the answer/offer handler or the 2s handshake timer.
        peer.renegotiatePending = true;
        return;
      }
      await createAndSendOffer(peer, true);
    },
    [createAndSendOffer]
  );

  /** Retry ICE/offer a few times while a direct P2P connection is down. */
  const scheduleReconnect = useCallback(
    (peer: PeerState, firstDelay = 1500) => {
      if (peer.polite || peer.reconnectTimer !== null) return;
      const delays = [1500, 3000, 6000, 10000];
      const run = (delay: number, attempt: number) => {
        peer.reconnectTimer = window.setTimeout(() => {
          peer.reconnectTimer = null;
          if (!startedRef.current) return;
          if (peersRef.current.get(peer.remoteId) !== peer) return;
          if (
            peer.pc.connectionState === 'connected' ||
            peer.pc.connectionState === 'closed'
          ) {
            return;
          }
          try {
            peer.pc.restartIce();
          } catch {
            // Not all browsers expose restartIce.
          }
          if (peer.pc.signalingState === 'stable') {
            void createAndSendOffer(peer, true);
          } else if (
            peer.pc.signalingState === 'have-local-offer' &&
            peer.pc.localDescription
          ) {
            // The answer may have been missed; replay the pending offer.
            void sendOffer(
              clientKeyRef.current,
              peer.remoteId,
              peer.pc.localDescription,
              optionsRef.current.self
            ).catch(() => {});
          }
          if (attempt + 1 < delays.length) {
            run(delays[attempt + 1], attempt + 1);
          }
        }, delay);
      };
      run(firstDelay, 0);
    },
    [createAndSendOffer]
  );

  const ensurePeer = useCallback(
    (remote: WebRTCPeerInfo): PeerState | null => {
      const existing = peersRef.current.get(remote.id);
      if (existing) {
        existing.remoteName = remote.name;
        return existing;
      }
      const self = selfIdRef.current
        ? participantsRef.current.find(
            (person) => person.id === selfIdRef.current
          ) ?? null
        : null;
      if (!self) return null;

      const iceServers = optionsRef.current.iceServers;
      const pc = createPeerConnection(iceServers);
      const peer: PeerState = {
        pc,
        remoteId: remote.id,
        remoteName: remote.name,
        // The participant with the lexicographically larger id answers.
        polite: String(self.id) > String(remote.id),
        offerSent: false,
        readySent: false,
        remoteReady: false,
        makingOffer: false,
        ignoreOffer: false,
        queuedCandidates: [],
        remoteStream: new MediaStream(),
        audioSender: null,
        videoSender: null,
        reconnectTimer: null,
        hasNegotiated: false,
        renegotiatePending: false,
      };

      // Register the peer before adding tracks so the async
      // `negotiationneeded` event can find it in the map.
      peersRef.current.set(remote.id, peer);

      // Any local media change (new mic track, camera, share) that needs a new
      // m-line/negotiation is offered here once the initial handshake finished.
      pc.onnegotiationneeded = () => {
        if (!startedRef.current) return;
        if (peersRef.current.get(remote.id) !== peer) return;
        peer.renegotiatePending = true;
        if (
          !peer.hasNegotiated ||
          peer.makingOffer ||
          peer.pc.signalingState !== 'stable'
        ) {
          return;
        }
        peer.renegotiatePending = false;
        void createAndSendOffer(peer, true);
      };

      // Attach every live capture track, not just `localStreamRef`: the stream
      // snapshot can be rebuilt by a camera/share toggle, and a peer created
      // afterwards must still send the microphone audio.
      const local = localStreamRef.current;
      const attached = new Set<string>();
      const addTrackOnce = (track: MediaStreamTrack | null | undefined) => {
        if (!track || track.readyState === 'ended' || attached.has(track.id)) return;
        attached.add(track.id);
        const sender = pc.addTrack(track, local ?? new MediaStream([track]));
        if (track.kind === 'audio') peer.audioSender = sender;
        else peer.videoSender = sender;
      };
      local?.getTracks().forEach(addTrackOnce);
      addTrackOnce(micTrackRef.current);
      addTrackOnce(cameraTrackRef.current);
      // Voice rooms still need a video m-line so screen sharing can replace
      // its track later without renegotiating a brand-new connection.
      if (optionsRef.current.kind === 'voice' && !peer.videoSender) {
        peer.videoSender = pc.addTransceiver('video', {
          direction: 'sendrecv',
        }).sender;
      }
      const screenTrack = screenTrackRef.current;
      if (screenTrack && peer.videoSender) {
        void peer.videoSender.replaceTrack(screenTrack).catch(() => {});
      }

      pc.onicecandidate = (event) => {
        if (!event.candidate || !startedRef.current) return;
        // Stop relaying candidates once this peer has been torn down (call
        // ended or peer replaced); stale candidates fail server-side checks.
        if (peersRef.current.get(peer.remoteId) !== peer) return;
        void sendIceCandidate(
          clientKeyRef.current,
          peer.remoteId,
          event.candidate.toJSON(),
          optionsRef.current.self
        ).catch(() => {});
      };

      pc.ontrack = (event) => {
        // Diagnostic: a remote audio track here means the far side's mic is
        // actually reaching this browser.
        console.log(
          '[webrtc] remote track from',
          peer.remoteName,
          '|',
          event.track.kind,
          '|',
          event.track.readyState
        );
        // Build our own stable stream from every incoming track. Some browsers
        // deliver `event.streams` empty or a different MediaStream instance per
        // track; publishing a fresh snapshot makes React notice late audio/video
        // tracks and lets the remote <audio> element start playing immediately.
        let changed = false;
        const incoming = [event.track, ...(event.streams[0]?.getTracks() ?? [])];
        for (const track of incoming) {
          if (!track) continue;
          if (peer.remoteStream.getTracks().some((existing) => existing.id === track.id)) {
            continue;
          }
          peer.remoteStream.addTrack(track);
          changed = true;
        }
        if (changed) {
          // Publish the same live MediaStream object instead of a fresh
          // snapshot: tracks added later arrive through the stream's own
          // `addtrack` event, so the playback element never swaps `srcObject`
          // (a swap restarts playback and can leave audio silent).
          publishRemoteStream(peer.remoteId, peer.remoteStream);
        }
        event.track.addEventListener(
          'ended',
          () => {
            if (peersRef.current.get(peer.remoteId) !== peer) return;
            peer.remoteStream.removeTrack(event.track);
            if (peer.remoteStream.getTracks().length === 0) {
              removeRemoteStream(peer.remoteId);
            }
          },
          { once: true }
        );
      };

      pc.onconnectionstatechange = () => {
        // Diagnostic: must reach 'connected'; 'failed'/'disconnected' mean the
        // ICE path (NAT/TURN) did not complete.
        console.log('[webrtc] connectionState', peer.remoteName, '->', pc.connectionState);
        if (pc.connectionState === 'connected') {
          logPeerTransceivers(peer.remoteName, 'connected', pc);
        }
        refreshAggregate();
        if (pc.connectionState === 'connected') {
          if (peer.reconnectTimer !== null) {
            window.clearTimeout(peer.reconnectTimer);
            peer.reconnectTimer = null;
          }
        } else if (pc.connectionState === 'failed') {
          scheduleReconnect(peer, 800);
        } else if (pc.connectionState === 'disconnected') {
          scheduleReconnect(peer, 3000);
        }
      };

      pc.oniceconnectionstatechange = () => {
        console.log('[webrtc] iceConnectionState', peer.remoteName, '->', pc.iceConnectionState);
        if (pc.iceConnectionState === 'failed') {
          scheduleReconnect(peer, 800);
        } else if (
          pc.iceConnectionState === 'connected' ||
          pc.iceConnectionState === 'completed'
        ) {
          if (peer.reconnectTimer !== null) {
            window.clearTimeout(peer.reconnectTimer);
            peer.reconnectTimer = null;
          }
        }
      };

      return peer;
    },
    [
      createAndSendOffer,
      publishRemoteStream,
      refreshAggregate,
      removeRemoteStream,
      scheduleReconnect,
    ]
  );

  const sendReadyToPeer = useCallback(
    (peer: PeerState) => {
      if (peer.readySent) return;
      peer.readySent = true;
      void sendReady(
        clientKeyRef.current,
        peer.remoteId,
        optionsRef.current.self
      ).catch(() => {
        peer.readySent = false;
      });
    },
    []
  );

  const reconcilePeers = useCallback(() => {
    if (!startedRef.current) return;
    const selfIdValue = selfIdRef.current;
    if (!selfIdValue) return;
    const joined = participantsRef.current.filter(
      (person) => person.status === 'joined' && person.id !== selfIdValue
    );
    const activeIds = new Set(joined.map((person) => person.id));

    for (const [id, peer] of Array.from(peersRef.current.entries())) {
      if (activeIds.has(id)) continue;
      peersRef.current.delete(id);
      closePeer(peer);
      removeRemoteStream(id);
    }

    for (const remote of joined) {
      const peer = ensurePeer(remote);
      if (!peer) continue;
      peer.remoteName = remote.name;
      sendReadyToPeer(peer);
      if (peer.remoteReady && !peer.polite && !peer.offerSent) {
        void createAndSendOffer(peer);
      }
    }
    refreshAggregate();
  }, [
    closePeer,
    createAndSendOffer,
    ensurePeer,
    refreshAggregate,
    removeRemoteStream,
    sendReadyToPeer,
  ]);

  const handleSignal = useCallback(
    async (signal: PendingSignal): Promise<boolean> => {
      const remote = participantsRef.current.find(
        (person) => person.id === signal.senderId
      );
      // The roster can trail the signal by a tick (the sender joined first).
      // Returning false leaves the signal unacknowledged so it can be replayed
      // once the participant row arrives, instead of being lost.
      if (!remote) return false;

      if (signal.type === 'hangup') {
        const peer = peersRef.current.get(signal.senderId);
        if (peer) {
          peersRef.current.delete(signal.senderId);
          closePeer(peer);
          removeRemoteStream(signal.senderId);
          refreshAggregate();
        }
        return true;
      }

      if (!startedRef.current) return false;
      const peer = ensurePeer(remote);
      if (!peer) return false;
      // The document adapter may hand back a JSON text column as a string when
      // a row was written by a path that did not go through it. Decode here so
      // SDP/ICE always reach `setRemoteDescription` as an object.
      const rawPayload = signal.payload;
      const payload =
        typeof rawPayload === 'string'
          ? (() => {
              try {
                return JSON.parse(rawPayload) as Record<string, unknown>;
              } catch {
                return {} as Record<string, unknown>;
              }
            })()
          : ((rawPayload ?? {}) as Record<string, unknown>);

      if (signal.type === 'ready') {
        peer.remoteReady = true;
        if (!peer.polite && !peer.offerSent) {
          await createAndSendOffer(peer);
        }
        return true;
      }

      if (signal.type === 'offer') {
        const sdp = typeof payload.sdp === 'string' ? payload.sdp : '';
        if (!sdp) return true;
        const offerCollision =
          peer.makingOffer || peer.pc.signalingState !== 'stable';
        peer.ignoreOffer = !peer.polite && offerCollision;
        if (peer.ignoreOffer) return true;
        if (offerCollision) {
          await peer.pc.setLocalDescription({ type: 'rollback' });
        }
        console.log(
          '[webrtc] remote offer audio directions',
          peer.remoteName,
          audioDirectionsFromSdp(sdp)
        );
        const firstNegotiation = !peer.hasNegotiated;
        await peer.pc.setRemoteDescription({ type: 'offer', sdp });
        await flushCandidates(peer);
        logPeerTransceivers(peer.remoteName, 'after remote offer', peer.pc);
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        console.log(
          '[webrtc] local answer audio directions',
          peer.remoteName,
          audioDirectionsFromSdp(peer.pc.localDescription?.sdp ?? answer.sdp)
        );
        logPeerTransceivers(peer.remoteName, 'after local answer', peer.pc);
        await sendAnswer(
          clientKeyRef.current,
          peer.remoteId,
          peer.pc.localDescription ?? answer,
          optionsRef.current.self
        );
        peer.hasNegotiated = true;
        if (peer.renegotiatePending) {
          peer.renegotiatePending = false;
          // The first answer already carries every local track; only a media
          // change made after the handshake needs a follow-up offer.
          if (!firstNegotiation) void createAndSendOffer(peer, true);
        }
        return true;
      }

      if (signal.type === 'answer') {
        const sdp = typeof payload.sdp === 'string' ? payload.sdp : '';
        if (!sdp) return true;
        if (peer.pc.signalingState === 'stable') return true;
        console.log(
          '[webrtc] remote answer audio directions',
          peer.remoteName,
          audioDirectionsFromSdp(sdp)
        );
        await peer.pc.setRemoteDescription({ type: 'answer', sdp });
        await flushCandidates(peer);
        logPeerTransceivers(peer.remoteName, 'after remote answer', peer.pc);
        peer.offerSent = true;
        peer.hasNegotiated = true;
        if (peer.renegotiatePending) {
          peer.renegotiatePending = false;
          void createAndSendOffer(peer, true);
        }
        return true;
      }

      if (signal.type === 'ice-candidate') {
        const candidate = payload.candidate;
        if (typeof candidate !== 'string' || !candidate) return true;
        const init: RTCIceCandidateInit = {
          candidate,
          sdpMid: typeof payload.sdpMid === 'string' ? payload.sdpMid : null,
          sdpMLineIndex:
            typeof payload.sdpMLineIndex === 'number'
              ? payload.sdpMLineIndex
              : null,
          usernameFragment:
            typeof payload.usernameFragment === 'string'
              ? payload.usernameFragment
              : null,
        };
        if (peer.pc.remoteDescription) {
          try {
            await peer.pc.addIceCandidate(init);
          } catch {
            // Ignore candidates that no longer apply.
          }
        } else {
          peer.queuedCandidates.push(init);
        }
      }
      // media-update is advisory; participant rows already carry the live state.
      return true;
    },
    [
      closePeer,
      createAndSendOffer,
      ensurePeer,
      flushCandidates,
      refreshAggregate,
      removeRemoteStream,
    ]
  );

  useEffect(() => {
    signalHandlerRef.current = (signals) => {
      const fresh = signals.filter(
        (signal) => !processedSignalsRef.current.has(signal._id)
      );
      if (fresh.length === 0) return;
      for (const signal of fresh) {
        processedSignalsRef.current.add(signal._id);
      }
      if (processedSignalsRef.current.size > 2000) {
        processedSignalsRef.current = new Set(
          Array.from(processedSignalsRef.current).slice(-500)
        );
      }
      void (async () => {
        const applied: string[] = [];
        for (const signal of fresh) {
          let ok = false;
          try {
            ok = await handleSignal(signal);
          } catch (error) {
            ok = false;
            notifyError(errorMessage(error, 'A signaling message could not be applied.'));
          }
          if (ok) applied.push(signal._id);
          else if (startedRef.current) deferredSignalsRef.current.push(signal);
        }
        if (deferredSignalsRef.current.length > 200) {
          deferredSignalsRef.current = deferredSignalsRef.current.slice(-200);
        }
        if (applied.length === 0) return;
        try {
          await acknowledgeSignals(
            clientKeyRef.current,
            applied,
            optionsRef.current.self
          );
        } catch {
          // Unacknowledged signals are retried by the next subscription update.
        }
      })();
    };
  }, [handleSignal, notifyError]);

  /** Replays signals that arrived before their sender was in the roster. */
  const flushDeferredSignals = useCallback(async () => {
    if (!startedRef.current || deferredSignalsRef.current.length === 0) return;
    const pending = deferredSignalsRef.current;
    deferredSignalsRef.current = [];
    const applied: string[] = [];
    for (const signal of pending) {
      const known = participantsRef.current.some(
        (person) => person.id === signal.senderId
      );
      if (!known) {
        deferredSignalsRef.current.push(signal);
        continue;
      }
      let ok = false;
      try {
        ok = await handleSignal(signal);
      } catch {
        ok = false;
      }
      if (ok) applied.push(signal._id);
      else deferredSignalsRef.current.push(signal);
    }
    if (applied.length === 0) return;
    try {
      await acknowledgeSignals(
        clientKeyRef.current,
        applied,
        optionsRef.current.self
      );
    } catch {
      // Retried on the next roster update.
    }
  }, [handleSignal]);

  useEffect(() => {
    if (!isMediaReady || !options.active || !options.clientKey) return;
    return watchPendingSignals(
      options.clientKey,
      options.self,
      (signals) => signalHandlerRef.current(signals),
      (error) => notifyError(error.message)
    );
  }, [
    isMediaReady,
    notifyError,
    options.active,
    options.clientKey,
    options.self.email,
    options.self.name,
  ]);

  useEffect(() => {
    if (!isMediaReady || !options.active) return;
    reconcilePeers();
    void flushDeferredSignals();
  }, [
    isMediaReady,
    options.active,
    options.participants,
    reconcilePeers,
    flushDeferredSignals,
  ]);

  // Retry unsent handshakes and deferred signals until peers connect. A lost
  // "ready" or offer (for example from a brief network drop) must not leave
  // the call stuck in "Connecting" forever.
  useEffect(() => {
    if (!isMediaReady || !options.active || !options.clientKey) return;
    const timer = window.setInterval(() => {
      if (!startedRef.current) return;
      for (const peer of peersRef.current.values()) {
        // Media changes made while a negotiation was in flight must still be
        // offered, even on an already connected peer.
        if (
          peer.hasNegotiated &&
          peer.renegotiatePending &&
          peer.pc.signalingState === 'stable' &&
          !peer.makingOffer
        ) {
          peer.renegotiatePending = false;
          void createAndSendOffer(peer, true);
        }
        if (peer.pc.connectionState === 'connected') continue;
        if (!peer.readySent) sendReadyToPeer(peer);
        if (peer.remoteReady && !peer.polite && !peer.offerSent) {
          void createAndSendOffer(peer);
        }
      }
      void flushDeferredSignals();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [
    isMediaReady,
    options.active,
    options.clientKey,
    sendReadyToPeer,
    createAndSendOffer,
    flushDeferredSignals,
  ]);

  const start = useCallback(async () => {
    if (startedRef.current) return;
    if (startingRef.current) return startingRef.current;
    if (
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      notifyError('This browser does not support WebRTC microphone access.');
      publishState('failed');
      return;
    }

    const generation = ++generationRef.current;
    publishState('connecting');

    // Diagnostic: record the microphone permission state up front so a denied
    // or prompt-pending permission is distinguishable from a capture failure.
    if (navigator.permissions) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          console.log('[webrtc] microphone permission:', status.state);
        })
        .catch(() => {});
    }

    const run = (async () => {
      const kind = optionsRef.current.kind;
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: AUDIO_CONSTRAINTS,
          video: kind === 'video' ? preferredVideoConstraints() : false,
        });
      } catch (error) {
        if (kind !== 'video') throw error;
        // A machine without a camera can still join a video room by audio.
        stream = await navigator.mediaDevices.getUserMedia({
          audio: AUDIO_CONSTRAINTS,
          video: false,
        });
        notifyError('Camera unavailable. Joined with audio only.');
      }

      if (generation !== generationRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const audio = stream.getAudioTracks()[0] ?? null;
      const video = stream.getVideoTracks()[0] ?? null;
      micTrackRef.current = audio;
      cameraTrackRef.current = video;
      if (audio) audio.enabled = !optionsRef.current.startWithAudioMuted;
      if (video) video.enabled = !optionsRef.current.startWithVideoMuted;
      // Diagnostic: the mic must be captured and enabled before any offer is
      // negotiated; this line proves it happened for the current call.
      console.log(
        '[webrtc] local capture:',
        kind,
        '| audio tracks =',
        stream.getAudioTracks().length,
        '| mic enabled =',
        audio?.enabled
      );

      localStreamRef.current = stream;
      startedRef.current = true;
      setLocalStream(stream);
      setTrackState({
        audioEnabled: audio?.enabled ?? false,
        videoEnabled: video?.enabled ?? false,
        screenSharing: false,
      });
      setIsMediaReady(true);
      publishState('connecting');
    })();

    startingRef.current = run;
    run
      .catch((error) => {
        if (generation === generationRef.current) {
          startedRef.current = false;
          setIsMediaReady(false);
        }
        notifyError(errorMessage(error, 'Could not start call media.'));
        publishState('failed');
      })
      .finally(() => {
        if (startingRef.current === run) startingRef.current = null;
      });
    return run;
  }, [notifyError, publishState]);

  const stop = useCallback(async (keyOverride?: string) => {
    // Use the call key of the session being stopped. When the stage stays
    // mounted while switching calls, clientKeyRef already points at the new
    // call, and a hangup addressed with the new key would target a participant
    // id that only exists in the old call (a server-side "receiver is not a
    // participant" error).
    const callKey = keyOverride ?? clientKeyRef.current;
    generationRef.current += 1;
    startingRef.current = null;
    startedRef.current = false;
    deferredSignalsRef.current = [];

    const peers = Array.from(peersRef.current.values());
    peersRef.current.clear();
    for (const peer of peers) {
      void sendHangup(
        callKey,
        peer.remoteId,
        optionsRef.current.self
      ).catch(() => {});
      closePeer(peer);
    }

    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    screenStreamRef.current = null;
    micTrackRef.current = null;
    cameraTrackRef.current = null;
    screenTrackRef.current = null;

    diagnosticsPrevRef.current.clear();
    setLocalStream(null);
    setScreenStream(null);
    setRemoteStreams(new Map());
    setTrackState({
      audioEnabled: true,
      videoEnabled: false,
      screenSharing: false,
    });
    setIsMediaReady(false);
    publishState('idle');
  }, [closePeer, publishState]);

  useEffect(() => {
    const callKey = options.clientKey;
    if (options.active) {
      void start();
    } else {
      void stop(callKey);
    }
    return () => {
      void stop(callKey);
    };
  }, [options.active, options.clientKey, start, stop]);

  const sendMediaUpdateToAll = useCallback(
    (patch: { isMuted?: boolean; isCameraOn?: boolean; isScreenSharing?: boolean }) => {
      for (const peer of peersRef.current.values()) {
        void sendMediaUpdate(
          clientKeyRef.current,
          peer.remoteId,
          patch,
          optionsRef.current.self
        ).catch(() => {});
      }
    },
    []
  );

  const toggleAudio = useCallback(async () => {
    let track = micTrackRef.current;
    if (!track || track.readyState === 'ended') {
      // Mic was never captured or the device track died (permission revoked,
      // device unplugged). Re-capture and re-attach to every peer.
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: AUDIO_CONSTRAINTS,
        });
        const fresh = stream.getAudioTracks()[0] ?? null;
        if (!fresh) return false;
        const previous = micTrackRef.current;
        micTrackRef.current = fresh;
        fresh.enabled = true;
        let local = localStreamRef.current;
        if (local) {
          if (previous && previous.id !== fresh.id) {
            try {
              local.removeTrack(previous);
            } catch {
              // Was not part of the local stream.
            }
            previous.stop();
          }
          if (!local.getAudioTracks().includes(fresh)) local.addTrack(fresh);
        } else {
          local = new MediaStream([fresh]);
          localStreamRef.current = local;
        }
        setLocalStream(new MediaStream(local.getTracks()));
        for (const peer of peersRef.current.values()) {
          if (peer.audioSender) {
            await peer.audioSender.replaceTrack(fresh);
          } else {
            peer.audioSender = peer.pc.addTrack(fresh, local);
            await requestNegotiation(peer);
          }
        }
        setTrackState((prev) => ({ ...prev, audioEnabled: true }));
        sendMediaUpdateToAll({ isMuted: false });
        return true;
      } catch (error) {
        notifyError(errorMessage(error, 'Microphone permission was denied.'));
        return false;
      }
    }
    const enabled = !track.enabled;
    track.enabled = enabled;
    setTrackState((prev) => ({ ...prev, audioEnabled: enabled }));
    sendMediaUpdateToAll({ isMuted: !enabled });
    return enabled;
  }, [notifyError, requestNegotiation, sendMediaUpdateToAll]);

  const toggleVideo = useCallback(async () => {
    const existing = cameraTrackRef.current;
    if (existing) {
      const enabled = !existing.enabled;
      existing.enabled = enabled;
      setTrackState((prev) => ({ ...prev, videoEnabled: enabled }));
      sendMediaUpdateToAll({ isCameraOn: enabled });
      return enabled;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: preferredVideoConstraints(),
      });
      const track = stream.getVideoTracks()[0];
      if (!track) return false;
      cameraTrackRef.current = track;
      track.enabled = true;
      let local = localStreamRef.current;
      if (!local) {
        // Keep the microphone track in the rebuilt local stream; dropping it
        // here would leave peers created afterwards with video only.
        const seedTracks: MediaStreamTrack[] = [];
        if (micTrackRef.current && micTrackRef.current.readyState === 'live') {
          seedTracks.push(micTrackRef.current);
        }
        seedTracks.push(track);
        local = new MediaStream(seedTracks);
        localStreamRef.current = local;
      } else if (!local.getVideoTracks().includes(track)) {
        local.addTrack(track);
      }
      setLocalStream(new MediaStream(local.getTracks()));

      if (!screenTrackRef.current) {
        for (const peer of peersRef.current.values()) {
          if (peer.videoSender) {
            await peer.videoSender.replaceTrack(track);
          } else {
            peer.videoSender = peer.pc.addTrack(track, local);
            await requestNegotiation(peer);
          }
        }
      }
      setTrackState((prev) => ({ ...prev, videoEnabled: true }));
      sendMediaUpdateToAll({ isCameraOn: true });
      return true;
    } catch (error) {
      notifyError(errorMessage(error, 'Camera permission was denied.'));
      return false;
    }
  }, [notifyError, requestNegotiation, sendMediaUpdateToAll]);

  const startScreenShare = useCallback(async () => {
    if (screenTrackRef.current) return true;
    if (
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== 'function'
    ) {
      notifyError('Screen sharing is not supported by this browser.');
      return false;
    }

    let display: MediaStream;
    try {
      display = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
    } catch (error) {
      const denied =
        error instanceof DOMException &&
        (error.name === 'NotAllowedError' || error.name === 'AbortError');
      notifyError(
        denied
          ? 'Screen share was cancelled or denied.'
          : errorMessage(error, 'Could not start screen sharing.')
      );
      return false;
    }

    const track = display.getVideoTracks()[0];
    if (!track) {
      display.getTracks().forEach((item) => item.stop());
      notifyError('No screen was selected.');
      return false;
    }

    screenStreamRef.current = display;
    screenTrackRef.current = track;
    setScreenStream(display);

    for (const peer of peersRef.current.values()) {
      try {
        if (peer.videoSender) {
          await peer.videoSender.replaceTrack(track);
        } else {
          peer.videoSender = peer.pc.addTransceiver(track, {
            direction: 'sendonly',
          }).sender;
          await requestNegotiation(peer);
        }
      } catch {
        // One failed peer should not stop the remaining shares.
      }
    }

    track.addEventListener('ended', () => {
      void stopScreenShareRef.current();
    });
    setTrackState((prev) => ({ ...prev, screenSharing: true }));
    sendMediaUpdateToAll({ isScreenSharing: true });
    return true;
  }, [notifyError, requestNegotiation, sendMediaUpdateToAll]);

  const stopScreenShare = useCallback(async () => {
    const display = screenStreamRef.current;
    const camera = cameraTrackRef.current;
    if (!display && !screenTrackRef.current) {
      setTrackState((prev) =>
        prev.screenSharing ? { ...prev, screenSharing: false } : prev
      );
      return false;
    }

    screenStreamRef.current = null;
    screenTrackRef.current = null;
    display?.getTracks().forEach((track) => track.stop());
    setScreenStream(null);

    for (const peer of peersRef.current.values()) {
      if (!peer.videoSender) continue;
      try {
        await peer.videoSender.replaceTrack(
          camera && camera.readyState === 'live' ? camera : null
        );
      } catch {
        // Sender may already be closed.
      }
    }

    setTrackState((prev) => ({ ...prev, screenSharing: false }));
    sendMediaUpdateToAll({ isScreenSharing: false });
    return true;
  }, [sendMediaUpdateToAll]);

  stopScreenShareRef.current = stopScreenShare;

  const switchDevice = useCallback(
    async (kind: 'audio' | 'video', deviceId: string) => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia(
          kind === 'audio'
            ? { audio: { deviceId: { exact: deviceId } }, video: false }
            : { audio: false, video: { deviceId: { exact: deviceId } } }
        );
        const newTrack =
          kind === 'audio'
            ? stream.getAudioTracks()[0]
            : stream.getVideoTracks()[0];
        if (!newTrack) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        const oldTrack =
          kind === 'audio' ? micTrackRef.current : cameraTrackRef.current;
        if (kind === 'audio') micTrackRef.current = newTrack;
        else cameraTrackRef.current = newTrack;

        let local = localStreamRef.current;
        if (!local) {
          local = new MediaStream();
          localStreamRef.current = local;
        }
        if (oldTrack) {
          try {
            local.removeTrack(oldTrack);
          } catch {
            // Not part of the stream.
          }
          oldTrack.stop();
        }
        if (!local.getTracks().includes(newTrack)) local.addTrack(newTrack);
        setLocalStream(new MediaStream(local.getTracks()));

        if (!(kind === 'video' && screenTrackRef.current)) {
          for (const peer of peersRef.current.values()) {
            const sender =
              kind === 'audio' ? peer.audioSender : peer.videoSender;
            if (sender) {
              await sender.replaceTrack(newTrack);
            } else {
              const nextSender = peer.pc.addTrack(newTrack, local);
              if (kind === 'audio') peer.audioSender = nextSender;
              else peer.videoSender = nextSender;
              await requestNegotiation(peer);
            }
          }
        }

        setTrackState((prev) => ({
          ...prev,
          ...(kind === 'audio'
            ? { audioEnabled: newTrack.enabled }
            : { videoEnabled: newTrack.enabled }),
        }));
      } catch (error) {
        notifyError(errorMessage(error, 'Could not switch media device.'));
      }
    },
    [notifyError, requestNegotiation]
  );

  const getConnectionQuality = useCallback(async (): Promise<ConnectionQuality | null> => {
    const peers = Array.from(peersRef.current.values()).filter(
      (peer) => peer.pc.connectionState === 'connected'
    );
    if (peers.length === 0) return null;

    let rtt = 0;
    let rttSamples = 0;
    let jitter = 0;
    let packetsLost = 0;
    let packetsReceived = 0;

    for (const peer of peers) {
      try {
        const stats = await peer.pc.getStats();
        stats.forEach((report) => {
          const value = report as unknown as Record<string, unknown>;
          if (
            value.type === 'candidate-pair' &&
            value.state === 'succeeded' &&
            typeof value.currentRoundTripTime === 'number'
          ) {
            rtt += value.currentRoundTripTime * 1000;
            rttSamples += 1;
          }
          if (value.type === 'remote-inbound-rtp' && value.kind === 'audio') {
            if (typeof value.jitter === 'number') {
              jitter = Math.max(jitter, value.jitter * 1000);
            }
            if (typeof value.packetsLost === 'number') {
              packetsLost += value.packetsLost;
            }
          }
          if (value.type === 'inbound-rtp' && value.kind === 'audio') {
            if (typeof value.packetsReceived === 'number') {
              packetsReceived += value.packetsReceived;
            }
          }
        });
      } catch {
        // Stats are best-effort.
      }
    }

    const totalPackets = packetsReceived + packetsLost;
    return {
      rtt: rttSamples > 0 ? rtt / rttSamples : 0,
      jitter,
      packetLoss: totalPackets > 0 ? packetsLost / totalPackets : 0,
    };
  }, []);

  /**
   * Periodic media-health snapshot per peer. `connectionState: connected`
   * alone does not prove audio flows — the selected candidate pair, the
   * inbound/outbound RTP counters, audio levels/energy and track states tell
   * capture, transmit, ICE and reception failures apart from each other.
   *
   * Every entry names the remote participant and separates `outboundAudio`
   * (what this browser sends) from `inboundAudio` (what it receives). Only
   * counters and levels are logged, never audio content.
   */
  const logPeerDiagnostics = useCallback(async () => {
    if (!startedRef.current) return;
    const numberOrNull = (value: unknown): number | null =>
      typeof value === 'number' && Number.isFinite(value) ? value : null;
    const describeTrack = (track: MediaStreamTrack) => ({
      id: track.id,
      kind: track.kind,
      readyState: track.readyState,
      enabled: track.enabled,
      muted: track.muted,
    });
    const localTrackSet = new Set<MediaStreamTrack>();
    localStreamRef.current?.getTracks().forEach((track) => localTrackSet.add(track));
    if (micTrackRef.current) localTrackSet.add(micTrackRef.current);
    if (cameraTrackRef.current) localTrackSet.add(cameraTrackRef.current);
    const localTracks = Array.from(localTrackSet).map(describeTrack);

    for (const peer of peersRef.current.values()) {
      const line: Record<string, unknown> = {
        peer: { id: peer.remoteId, name: peer.remoteName },
        connectionState: peer.pc.connectionState,
        iceConnectionState: peer.pc.iceConnectionState,
        signalingState: peer.pc.signalingState,
        audioSenderAttached: Boolean(peer.audioSender),
        audioSenderTrack: peer.audioSender?.track
          ? {
              id: peer.audioSender.track.id,
              enabled: peer.audioSender.track.enabled,
              readyState: peer.audioSender.track.readyState,
              sameAsMicRef:
                Boolean(micTrackRef.current) &&
                peer.audioSender.track.id === micTrackRef.current?.id,
            }
          : null,
        localTracks,
        remoteTracks: peer.remoteStream.getTracks().map(describeTrack),
        transceivers: describeTransceivers(peer.pc),
      };

      const audioReport: {
        outbound: Record<string, unknown> | null;
        inbound: Record<string, unknown> | null;
        remoteInbound: Record<string, unknown> | null;
        selectedPair: Record<string, unknown> | null;
        transport: Record<string, unknown> | null;
      } = {
        outbound: null,
        inbound: null,
        remoteInbound: null,
        selectedPair: null,
        transport: null,
      };
      const codecs = new Map<
        string,
        { mimeType: string; clockRate: number | null; channels: number | null }
      >();
      const candidates = new Map<
        string,
        { candidateType: unknown; protocol: unknown; relayProtocol: unknown }
      >();
      let stats: RTCStatsReport | null = null;
      try {
        stats = await peer.pc.getStats();
      } catch {
        stats = null;
      }
      if (stats) {
        // Pass 1: codecs and candidates so later reports can reference them.
        stats.forEach((entry) => {
          const value = entry as unknown as Record<string, unknown>;
          const type = String(value.type ?? '');
          if (
            type === 'codec' &&
            typeof value.mimeType === 'string' &&
            value.mimeType.startsWith('audio/')
          ) {
            codecs.set(String(value.id), {
              mimeType: value.mimeType,
              clockRate: numberOrNull(value.clockRate),
              channels: numberOrNull(value.channels),
            });
          }
          if (type === 'local-candidate' || type === 'remote-candidate') {
            candidates.set(String(value.id), {
              candidateType: value.candidateType ?? null,
              protocol: value.protocol ?? null,
              relayProtocol: value.relayProtocol ?? null,
            });
          }
        });
        // Pass 2: transport, pair and RTP streams for this peer.
        stats.forEach((entry) => {
          const value = entry as unknown as Record<string, unknown>;
          const type = String(value.type ?? '');
          const isAudio = value.kind === 'audio' || value.mediaType === 'audio';
          if (type === 'candidate-pair' && value.state === 'succeeded') {
            const rtt = numberOrNull(value.currentRoundTripTime);
            audioReport.selectedPair = {
              localCandidate:
                candidates.get(String(value.localCandidateId)) ?? null,
              remoteCandidate:
                candidates.get(String(value.remoteCandidateId)) ?? null,
              nominated: Boolean(value.nominated),
              rttMs: rtt === null ? null : Math.round(rtt * 1000),
              availableOutgoingBitrate: numberOrNull(
                value.availableOutgoingBitrate
              ),
              bytesSent: numberOrNull(value.bytesSent),
              bytesReceived: numberOrNull(value.bytesReceived),
            };
          }
          if (type === 'transport') {
            audioReport.transport = {
              dtlsState: value.dtlsState ?? null,
              iceState: value.iceState ?? null,
              iceRole: value.iceRole ?? null,
              selectedCandidatePairId: value.selectedCandidatePairId ?? null,
            };
          }
          if (type === 'outbound-rtp' && isAudio) {
            audioReport.outbound = {
              packetsSent: numberOrNull(value.packetsSent),
              bytesSent: numberOrNull(value.bytesSent),
              audioLevel: numberOrNull(value.audioLevel),
              totalAudioEnergy: numberOrNull(value.totalAudioEnergy),
              totalSampleDuration: numberOrNull(value.totalSampleDuration),
              codec: codecs.get(String(value.codecId)) ?? null,
            };
          }
          if (type === 'inbound-rtp' && isAudio) {
            audioReport.inbound = {
              packetsReceived: numberOrNull(value.packetsReceived),
              bytesReceived: numberOrNull(value.bytesReceived),
              packetsLost: numberOrNull(value.packetsLost),
              jitter: numberOrNull(value.jitter),
              audioLevel: numberOrNull(value.audioLevel),
              totalAudioEnergy: numberOrNull(value.totalAudioEnergy),
              totalSampleDuration: numberOrNull(value.totalSampleDuration),
              concealedSamples: numberOrNull(value.concealedSamples),
              codec: codecs.get(String(value.codecId)) ?? null,
            };
          }
          if (type === 'remote-inbound-rtp' && isAudio) {
            audioReport.remoteInbound = {
              packetsLost: numberOrNull(value.packetsLost),
              jitter: numberOrNull(value.jitter),
              roundTripTime: numberOrNull(value.roundTripTime),
            };
          }
        });
      }

      const outSent = numberOrNull(audioReport.outbound?.packetsSent);
      const inReceived = numberOrNull(audioReport.inbound?.packetsReceived);
      const outEnergy = numberOrNull(audioReport.outbound?.totalAudioEnergy);
      const inEnergy = numberOrNull(audioReport.inbound?.totalAudioEnergy);
      const previous = diagnosticsPrevRef.current.get(peer.remoteId);
      const delta = {
        outboundPackets:
          previous && outSent !== null
            ? outSent - previous.sentPackets
            : null,
        inboundPackets:
          previous && inReceived !== null
            ? inReceived - previous.receivedPackets
            : null,
        outboundAudioEnergy:
          previous && outEnergy !== null
            ? Number((outEnergy - previous.sentEnergy).toFixed(6))
            : null,
        inboundAudioEnergy:
          previous && inEnergy !== null
            ? Number((inEnergy - previous.receivedEnergy).toFixed(6))
            : null,
      };
      diagnosticsPrevRef.current.set(peer.remoteId, {
        sentPackets: outSent ?? previous?.sentPackets ?? 0,
        receivedPackets: inReceived ?? previous?.receivedPackets ?? 0,
        sentEnergy: outEnergy ?? previous?.sentEnergy ?? 0,
        receivedEnergy: inEnergy ?? previous?.receivedEnergy ?? 0,
      });

      const warnings: string[] = [];
      const micTrack = micTrackRef.current;
      if (!micTrack || micTrack.readyState !== 'live') {
        warnings.push('no live microphone track');
      } else if (!micTrack.enabled) {
        warnings.push('microphone track is muted');
      }
      if (peer.pc.connectionState === 'connected') {
        if (!peer.audioSender) {
          warnings.push('no outbound audio sender attached');
        }
        if (outSent === 0) {
          warnings.push('outbound audio packets are zero');
        } else if (delta.outboundPackets === 0) {
          warnings.push('no outbound audio RTP in this interval');
        }
        if (!audioReport.inbound) {
          warnings.push('no inbound audio report from this peer');
        } else if (inReceived === 0) {
          warnings.push('inbound audio packets are zero');
        } else if (delta.inboundPackets === 0) {
          warnings.push('no inbound audio RTP in this interval');
        }
      }

      line.outboundAudio = audioReport.outbound;
      line.inboundAudio = audioReport.inbound;
      line.remoteReportedInbound = audioReport.remoteInbound;
      line.audioIntervalDelta = delta;
      line.selectedCandidatePair = audioReport.selectedPair;
      line.transport = audioReport.transport;
      line.audioCodecs = Array.from(codecs.values());
      line.warnings = warnings;
      const out = audioReport.outbound;
      const inc = audioReport.inbound;
      console.log(
        '[webrtc] media summary ' +
          JSON.stringify({
            peer: peer.remoteName,
            conn: peer.pc.connectionState,
            ice: peer.pc.iceConnectionState,
            senderTrack: line.audioSenderTrack,
            out: out
              ? {
                  sent: out.packetsSent,
                  bytes: out.bytesSent,
                  level: out.audioLevel,
                  energy: out.totalAudioEnergy,
                }
              : null,
            in: inc
              ? {
                  recv: inc.packetsReceived,
                  bytes: inc.bytesReceived,
                  level: inc.audioLevel,
                  energy: inc.totalAudioEnergy,
                  lost: inc.packetsLost,
                  jitter: inc.jitter,
                }
              : null,
            delta,
            pair: audioReport.selectedPair,
            localTracks,
            remoteTracks: peer.remoteStream.getTracks().map(describeTrack),
            warnings,
          })
      );
      console.log('[webrtc] media diagnostics', line);
    }
  }, []);

  // Sample media health every 5s while the call is active so one-way or no
  // audio can be localized without external tooling.
  useEffect(() => {
    if (!options.active) return;
    const timer = window.setInterval(() => {
      void logPeerDiagnostics();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [options.active, logPeerDiagnostics]);

  return {
    connectionState,
    isConnected: connectionState === 'connected',
    isMediaReady,
    selfId,
    localStream,
    screenStream,
    remoteStreams,
    trackState,
    start,
    stop,
    toggleAudio,
    toggleVideo,
    startScreenShare,
    stopScreenShare,
    switchDevice,
    getConnectionQuality,
  };
}
