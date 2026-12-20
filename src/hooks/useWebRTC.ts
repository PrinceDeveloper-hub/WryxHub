import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPeerConnection } from '@/lib/webrtc/peerConnection';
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
}

const normalize = (value?: string | null) => (value ?? '').trim().toLocaleLowerCase();

function sameName(a?: string | null, b?: string | null) {
  return Boolean(a && b && normalize(a) === normalize(b));
}

function findParticipant(
  participants: WebRTCPeerInfo[],
  self: CallerIdentity
): WebRTCPeerInfo | null {
  const email = normalize(self.email);
  const localPart = email ? email.split('@')[0] : '';
  return (
    participants.find(
      (person) =>
        (email && normalize(person.email) === email) ||
        sameName(person.name, self.name) ||
        (localPart ? sameName(person.name, localPart) : false)
    ) ?? null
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

  const selfParticipant = useMemo(
    () => findParticipant(options.participants, options.self),
    [options.participants, options.self]
  );
  const selfId = selfParticipant?.id ?? null;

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
        peer.offerSent = true;
        await sendOffer(
          clientKeyRef.current,
          peer.remoteId,
          peer.pc.localDescription ?? offer,
          optionsRef.current.self
        );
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
      if (peer.pc.signalingState !== 'stable') return;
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
      const self = findParticipant(
        participantsRef.current,
        optionsRef.current.self
      );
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
      };

      const local = localStreamRef.current;
      if (local) {
        for (const track of local.getTracks()) {
          const sender = pc.addTrack(track, local);
          if (track.kind === 'audio') peer.audioSender = sender;
          else peer.videoSender = sender;
        }
      }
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
          publishRemoteStream(
            peer.remoteId,
            new MediaStream(peer.remoteStream.getTracks())
          );
        }
        event.track.addEventListener(
          'ended',
          () => {
            if (peersRef.current.get(peer.remoteId) !== peer) return;
            const remaining = peer.remoteStream
              .getTracks()
              .filter((track) => track.id !== event.track.id);
            peer.remoteStream = new MediaStream(remaining);
            publishRemoteStream(
              peer.remoteId,
              new MediaStream(peer.remoteStream.getTracks())
            );
          },
          { once: true }
        );
      };

      pc.onconnectionstatechange = () => {
        // Diagnostic: must reach 'connected'; 'failed'/'disconnected' mean the
        // ICE path (NAT/TURN) did not complete.
        console.log('[webrtc] connectionState', peer.remoteName, '->', pc.connectionState);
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

      peersRef.current.set(remote.id, peer);
      return peer;
    },
    [createAndSendOffer, publishRemoteStream, refreshAggregate, scheduleReconnect]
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
    const self = findParticipant(participantsRef.current, optionsRef.current.self);
    if (!self) return;
    const joined = participantsRef.current.filter(
      (person) => person.status === 'joined' && person.id !== self.id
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
      const payload = (signal.payload ?? {}) as Record<string, unknown>;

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
        await peer.pc.setRemoteDescription({ type: 'offer', sdp });
        await flushCandidates(peer);
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        await sendAnswer(
          clientKeyRef.current,
          peer.remoteId,
          peer.pc.localDescription ?? answer,
          optionsRef.current.self
        );
        return true;
      }

      if (signal.type === 'answer') {
        const sdp = typeof payload.sdp === 'string' ? payload.sdp : '';
        if (!sdp) return true;
        if (peer.pc.signalingState === 'stable') return true;
        await peer.pc.setRemoteDescription({ type: 'answer', sdp });
        await flushCandidates(peer);
        peer.offerSent = true;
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

  const stop = useCallback(async () => {
    generationRef.current += 1;
    startingRef.current = null;
    startedRef.current = false;
    deferredSignalsRef.current = [];

    const peers = Array.from(peersRef.current.values());
    peersRef.current.clear();
    for (const peer of peers) {
      void sendHangup(
        clientKeyRef.current,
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
    if (options.active) {
      void start();
    } else {
      void stop();
    }
    return () => {
      void stop();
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
    if (!track) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: AUDIO_CONSTRAINTS,
        });
        track = stream.getAudioTracks()[0] ?? null;
        if (!track) return false;
        micTrackRef.current = track;
        const local = localStreamRef.current;
        if (local) {
          local.addTrack(track);
          setLocalStream(new MediaStream(local.getTracks()));
        } else {
          localStreamRef.current = new MediaStream([track]);
          setLocalStream(localStreamRef.current);
        }
        for (const peer of peersRef.current.values()) {
          if (peer.audioSender) {
            await peer.audioSender.replaceTrack(track);
          } else if (localStreamRef.current) {
            peer.audioSender = peer.pc.addTrack(track, localStreamRef.current);
            await requestNegotiation(peer);
          }
        }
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
        local = new MediaStream([track]);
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
   * alone does not prove audio flows — the selected candidate pair and the
   * inbound/outbound audio counters tell capture, transmit, ICE and reception
   * failures apart from each other.
   */
  const logPeerDiagnostics = useCallback(async () => {
    if (!startedRef.current) return;
    const localAudio = localStreamRef.current?.getAudioTracks() ?? [];
    for (const peer of peersRef.current.values()) {
      const remoteAudio = peer.remoteStream.getAudioTracks();
      const line: Record<string, unknown> = {
        peer: peer.remoteName,
        connectionState: peer.pc.connectionState,
        iceConnectionState: peer.pc.iceConnectionState,
        localAudioTracks: localAudio.length,
        localAudioEnabled: localAudio.some((track) => track.enabled),
        remoteAudioTracks: remoteAudio.length,
        remoteAudioReadyState:
          remoteAudio.map((track) => track.readyState).join(',') || 'none',
      };
      try {
        const stats = await peer.pc.getStats();
        // Collect candidate types first: a succeeded pair may appear before
        // its candidate reports, and `relay` here proves TURN is carrying media.
        const candidateTypes = new Map<string, unknown>();
        stats.forEach((report) => {
          const value = report as unknown as Record<string, unknown>;
          if (
            value.type === 'local-candidate' ||
            value.type === 'remote-candidate'
          ) {
            candidateTypes.set(String(value.id), value.candidateType);
          }
        });
        stats.forEach((report) => {
          const value = report as unknown as Record<string, unknown>;
          const isAudio = value.kind === 'audio' || value.mediaType === 'audio';
          if (value.type === 'candidate-pair' && value.state === 'succeeded') {
            line.selectedCandidatePair = {
              id: value.id,
              rttMs:
                typeof value.currentRoundTripTime === 'number'
                  ? Math.round(value.currentRoundTripTime * 1000)
                  : null,
              localType:
                candidateTypes.get(String(value.localCandidateId)) ?? null,
              remoteType:
                candidateTypes.get(String(value.remoteCandidateId)) ?? null,
            };
          }
          if (value.type === 'transport' && value.selectedCandidatePairId) {
            line.selectedPairId = value.selectedCandidatePairId;
          }
          if (value.type === 'inbound-rtp' && isAudio) {
            line.inboundAudio = {
              packetsReceived: value.packetsReceived,
              bytesReceived: value.bytesReceived,
              jitter: value.jitter,
            };
          }
          if (value.type === 'outbound-rtp' && isAudio) {
            line.outboundAudio = {
              packetsSent: value.packetsSent,
              bytesSent: value.bytesSent,
            };
          }
          if (
            value.type === 'codec' &&
            typeof value.mimeType === 'string' &&
            value.mimeType.startsWith('audio/')
          ) {
            line.audioCodec = value.mimeType;
          }
        });
      } catch {
        // Stats are best-effort diagnostics.
      }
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
