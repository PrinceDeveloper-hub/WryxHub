/**
 * useStream — orchestrates a native WebRTC livestream.
 *
 * Streamer side: opens a `MediaStream` (getUserMedia + getDisplayMedia), creates
 * one `RTCPeerConnection` per viewer (max 20), and sends offers through the
 * `stream_signals` table. Viewer side: creates one inbound PC, answers the offer.
 *
 * Recording peer is kept separate and does NOT count toward the 20-viewer cap.
 *
 * This hook reuses the existing `createPeerConnection` + `DEFAULT_ICE_SERVERS`
 * helpers and the `streamSignaling` client — Party code is never touched.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPeerConnection } from '@/lib/webrtc/peerConnection';
import { DEFAULT_ICE_SERVERS } from '@/lib/webrtc/iceServers';
import { useAuth } from '@/lib/auth';
import {
  sendStreamOffer,
  sendStreamAnswer,
  sendStreamIceCandidate,
  sendStreamHangup,
  subscribeStreamSignals,
  type StreamCallerIdentity,
} from '@/lib/webrtc/streamSignaling';

export interface StreamMediaState {
  audioMuted: boolean;
  videoMuted: boolean;
}

export interface UseStreamOptions {
  externalId: string;
  role: 'streamer' | 'viewer';
  receiverId?: string;
  maxViewers?: number;
}

export function useStream({ externalId, role, receiverId, maxViewers = 20 }: UseStreamOptions) {
  const auth = useAuth();
  const user = auth.user;
  const caller: StreamCallerIdentity = { name: user?.name, email: user?.email };

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [media, setMedia] = useState<StreamMediaState>({ audioMuted: false, videoMuted: false });
  const [connectedViewers, setConnectedViewers] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const unsubRef = useRef<(() => void) | null>(null);

  const stopLocal = useCallback(() => {
    localStream?.getTracks().forEach((t) => t.stop());
    setLocalStream(null);
  }, [localStream]);

  // Streamer: acquire camera + mic + screen share.
  const startCapture = useCallback(async (withScreen = true) => {
    try {
      const cam = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      let screen: MediaStream | null = null;
      if (withScreen) {
        try {
          screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        } catch {
          // Screen share optional; continue with camera only.
        }
      }
      const combined = new MediaStream();
      cam.getTracks().forEach((t) => combined.addTrack(t));
      screen?.getTracks().forEach((t) => combined.addTrack(t));
      setLocalStream(combined);
      return combined;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not access media devices');
      return null;
    }
  }, []);

  // Streamer: create a PC for a new viewer and send an offer.
  const connectViewer = useCallback(
    async (viewerId: string) => {
      if (pcsRef.current.size >= maxViewers) {
        setError(`Stream is at capacity (${maxViewers} viewers).`);
        return;
      }
      if (!localStream) {
        setError('No local media yet; start capture first.');
        return;
      }
      const pc = createPeerConnection(DEFAULT_ICE_SERVERS);
      localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendStreamIceCandidate(externalId, viewerId, e.candidate.toJSON(), caller).catch(() => {});
        }
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      pcsRef.current.set(viewerId, pc);
      setConnectedViewers(pcsRef.current.size);
      await sendStreamOffer(externalId, viewerId, offer, caller);
    },
    [externalId, localStream, maxViewers, caller],
  );

  // Viewer: handle an incoming offer from the streamer.
  const handleOffer = useCallback(
    async (fromStreamerId: string, sdp: string) => {
      const pc = createPeerConnection(DEFAULT_ICE_SERVERS);
      pc.ontrack = (e) => {
        const [stream] = e.streams;
        if (stream) setRemoteStream(stream);
      };
      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendStreamIceCandidate(externalId, fromStreamerId, e.candidate.toJSON(), caller).catch(() => {});
        }
      };
      await pc.setRemoteDescription({ type: 'offer', sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      pcsRef.current.set(fromStreamerId, pc);
      await sendStreamAnswer(externalId, fromStreamerId, answer, caller);
    },
    [externalId, caller],
  );

  // Handle incoming ICE candidates.
  const handleIce = useCallback(async (fromId: string, candidate: RTCIceCandidateInit) => {
    const pc = pcsRef.current.get(fromId);
    if (pc) {
      try {
        await pc.addIceCandidate(candidate);
      } catch (err) {
        console.warn('[stream] addIceCandidate failed', err);
      }
    }
  }, []);

  // Subscribe to signals addressed to this peer.
  useEffect(() => {
    const myId = receiverId ?? (role === 'streamer' ? 'streamer' : undefined);
    if (!myId || !externalId) return;
    const unsub = subscribeStreamSignals(externalId, myId, (signal) => {
      void (async () => {
        const payload = (signal.payload ?? {}) as Record<string, unknown>;
        switch (signal.type) {
          case 'offer':
            if (role === 'viewer' && typeof payload.sdp === 'string') {
              await handleOffer(signal.senderId, payload.sdp);
            }
            break;
          case 'answer': {
            const pc = pcsRef.current.get(signal.senderId);
            if (pc && typeof payload.sdp === 'string') {
              await pc.setRemoteDescription({ type: 'answer', sdp: payload.sdp });
            }
            break;
          }
          case 'ice-candidate':
            if (payload.candidate) {
              await handleIce(signal.senderId, payload.candidate as RTCIceCandidateInit);
            }
            break;
          case 'hangup':
            pcsRef.current.get(signal.senderId)?.close();
            pcsRef.current.delete(signal.senderId);
            setConnectedViewers(pcsRef.current.size);
            break;
          case 'media-update':
            // Surface media updates to consumers via the returned state.
            break;
          default:
            break;
        }
      })();
    });
    unsubRef.current = unsub;
    return () => {
      unsub();
      unsubRef.current = null;
    };
  }, [externalId, role, receiverId, handleOffer, handleIce]);

  const toggleAudio = useCallback(() => {
    setMedia((prev) => {
      const next = { ...prev, audioMuted: !prev.audioMuted };
      localStream?.getAudioTracks().forEach((t) => (t.enabled = !next.audioMuted));
      return next;
    });
  }, [localStream]);

  const toggleVideo = useCallback(() => {
    setMedia((prev) => {
      const next = { ...prev, videoMuted: !prev.videoMuted };
      localStream?.getVideoTracks().forEach((t) => (t.enabled = !next.videoMuted));
      return next;
    });
  }, [localStream]);

  const hangup = useCallback(async () => {
    for (const [id, pc] of pcsRef.current) {
      pc.close();
      await sendStreamHangup(externalId, id, caller).catch(() => {});
    }
    pcsRef.current.clear();
    setConnectedViewers(0);
    stopLocal();
    setRemoteStream(null);
  }, [externalId, caller, stopLocal]);

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      for (const pc of pcsRef.current.values()) pc.close();
      pcsRef.current.clear();
      localStream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    localStream,
    remoteStream,
    media,
    connectedViewers,
    maxViewers,
    error,
    startCapture,
    connectViewer,
    toggleAudio,
    toggleVideo,
    hangup,
    setError,
  };
}
