import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWebRTC } from '@/hooks/useWebRTC';
import type { MediaConnectionState } from '@/hooks/useWebRTC';
import {
  documentPipAvailable,
  openDocumentPip,
  openVideoPip,
  videoPipAvailable,
  type PipAction,
  type PipHandle,
  type PipOpenOptions,
} from '@/lib/pip/callPip';
import { primeCallAudio, releaseCallAudioContext } from '@/utils/callMedia';
import {
  callElapsedSeconds,
  sameCallSession,
  selectPipStream,
  type CallSessionConfig,
} from '@/utils/callSession';
import { formatCallTimer } from '@/utils/workspaceLogic';
import { screenPath } from '@/routes/paths';
import { CallAudioHost } from './CallAudioHost';

/**
 * Global call engine.
 *
 * It is mounted once above the router. RTCPeerConnections, MediaStreamTracks,
 * remote audio and the call timer live here, so no route change, call-view
 * unmount or visibilitychange can tear down a call. Call views are pure
 * presentation: they read this context and forward button presses to it.
 */

const NO_PARTICIPANTS: CallSessionConfig['participants'] = [];
const NO_ICE_SERVERS: RTCIceServer[] = [];

type PipMode = 'document' | 'video';

export interface CallEngineValue {
  session: CallSessionConfig | null;
  connectionState: MediaConnectionState;
  isConnected: boolean;
  isMediaReady: boolean;
  selfId: string | null;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  remoteStreams: Map<string, MediaStream>;
  trackState: { audioEnabled: boolean; videoEnabled: boolean; screenSharing: boolean };
  elapsedSec: number;
  elapsedLabel: string;
  blockedAudioPeers: ReadonlySet<string>;
  pipOpen: boolean;
  pipMode: PipMode | null;
  pipError: string | null;
  startSession: (config: CallSessionConfig) => void;
  endSession: () => void;
  toggleAudio: () => Promise<boolean>;
  toggleVideo: () => Promise<boolean>;
  startScreenShare: () => Promise<boolean>;
  stopScreenShare: () => Promise<boolean>;
  retryMedia: () => Promise<void>;
  openPip: () => Promise<boolean>;
  closePip: () => Promise<void>;
  returnToCall: () => void;
  unlockAudio: () => void;
  setAudioBlocked: (peerId: string, blocked: boolean) => void;
  registerEndCall: (handler: () => void) => void;
  /** Deafen silences all remote audio playback (party overlay/room control). */
  deafened: boolean;
  setDeafened: (deafened: boolean) => void;
}

const CallEngineContext = createContext<CallEngineValue | null>(null);

export function useCallEngine(): CallEngineValue {
  const value = useContext(CallEngineContext);
  if (!value) throw new Error('useCallEngine must be used inside CallEngineProvider');
  return value;
}

export function CallEngineProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [session, setSession] = useState<CallSessionConfig | null>(null);
  const [blockedAudioPeers, setBlockedAudioPeers] = useState<ReadonlySet<string>>(new Set());
  const [deafened, setDeafened] = useState(false);
  const [audioUnlockTick, setAudioUnlockTick] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [pip, setPip] = useState<{ open: boolean; mode: PipMode | null; error: string | null }>({
    open: false,
    mode: null,
    error: null,
  });

  const sessionRef = useRef<CallSessionConfig | null>(null);
  sessionRef.current = session;
  const pipRef = useRef(pip);
  pipRef.current = pip;
  const pipHandleRef = useRef<PipHandle | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement>(null);
  const startedAtRef = useRef<number | null>(null);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const self = useMemo(
    () => ({ name: session?.callerName, email: session?.callerEmail }),
    [session?.callerName, session?.callerEmail]
  );

  const rtc = useWebRTC({
    clientKey: session?.clientKey ?? '',
    self,
    kind: session?.kind ?? 'video',
    participants: session?.participants ?? NO_PARTICIPANTS,
    active: Boolean(session?.configured && session?.clientKey),
    iceServers: session?.iceServers ?? NO_ICE_SERVERS,
    selfId: session?.selfId ?? null,
    startWithAudioMuted: session?.startWithAudioMuted,
    startWithVideoMuted: session?.startWithVideoMuted,
    onError: (message) => console.warn('[call-engine]', message),
  });
  const rtcRef = useRef(rtc);
  rtcRef.current = rtc;

  const startSession = useCallback((config: CallSessionConfig) => {
    setSession((prev) => {
      if (prev && sameCallSession(prev, config)) return prev;
      console.log('[call-engine] start/update session', config.clientKey, config.kind);
      return config;
    });
  }, []);

  const closePip = useCallback(async () => {
    const handle = pipHandleRef.current;
    pipHandleRef.current = null;
    if (handle) await handle.close();
    setPip({ open: false, mode: null, error: null });
  }, []);
  const closePipRef = useRef(closePip);
  closePipRef.current = closePip;

  const endSession = useCallback(() => {
    if (!sessionRef.current) return;
    console.log('[call-engine] end session', sessionRef.current.clientKey);
    sessionRef.current = null;
    startedAtRef.current = null;
    setElapsedSec(0);
    setBlockedAudioPeers(new Set());
    setDeafened(false);
    setSession(null);
    releaseCallAudioContext();
    void closePipRef.current();
  }, []);

  const setAudioBlocked = useCallback((peerId: string, blocked: boolean) => {
    setBlockedAudioPeers((prev) => {
      if (prev.has(peerId) === blocked) return prev;
      const next = new Set(prev);
      if (blocked) next.add(peerId);
      else next.delete(peerId);
      return next;
    });
  }, []);

  const unlockAudio = useCallback(() => {
    primeCallAudio();
    setAudioUnlockTick((tick) => tick + 1);
  }, []);

  // Wall-clock duration: background tabs throttle setInterval, so always
  // compute from the start timestamp and resync when the tab becomes visible.
  useEffect(() => {
    if (!session?.configured || !session.clientKey || !session.timerRunning) {
      startedAtRef.current = null;
      setElapsedSec(0);
      return;
    }
    if (startedAtRef.current === null) startedAtRef.current = Date.now();
    const tick = () => setElapsedSec(callElapsedSeconds(startedAtRef.current));
    tick();
    const timer = window.setInterval(tick, 1000);
    const onVisibility = () => {
      // A visibility change never terminates the call; it only resyncs UI.
      console.log('[call-engine] visibilitychange', document.visibilityState);
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [session?.clientKey, session?.configured, session?.timerRunning]);

  // Keep the floating window's labels in sync with the global engine.
  useEffect(() => {
    pipHandleRef.current?.update({
      elapsedLabel: formatCallTimer(elapsedSec),
      audioEnabled: rtc.trackState.audioEnabled,
      cameraEnabled: rtc.trackState.videoEnabled,
      connectionState: rtc.connectionState,
    });
  }, [elapsedSec, rtc.trackState.audioEnabled, rtc.trackState.videoEnabled, rtc.connectionState]);

  const handlePipClose = useCallback(() => {
    pipHandleRef.current = null;
    setPip({ open: false, mode: null, error: null });
  }, []);

  const openPip = useCallback(async (): Promise<boolean> => {
    if (pipRef.current.open) return true;
    const active = sessionRef.current;
    if (!active) return false;
    // Document PiP must be requested inside the click gesture. Prime audio
    // here too, before any await, so the unlocked context is reused.
    primeCallAudio();
    const selected = selectPipStream(rtcRef.current.remoteStreams);
    const peer = active.participants.find((person) => person.id === selected?.peerId);
    const initials =
      peer?.initials ||
      (peer?.name ?? active.title ?? '?')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');
    const actionRef = (action: PipAction) => {
      const engine = rtcRef.current;
      if (action === 'toggle-audio') void engine.toggleAudio();
      else if (action === 'toggle-camera') void engine.toggleVideo();
      else if (action === 'return-to-call') returnToCallRef.current();
      else if (action === 'end-call') endCallRef.current();
    };
    const options: PipOpenOptions = {
      name: peer?.name ?? active.title ?? 'Call',
      initials: initials || '?',
      avatar: peer?.avatar,
      kind: active.kind,
      remoteStream: selected?.stream instanceof MediaStream ? selected.stream : null,
      localStream: rtcRef.current.localStream,
      audioEnabled: rtcRef.current.trackState.audioEnabled,
      cameraEnabled: rtcRef.current.trackState.videoEnabled,
      connectionState: rtcRef.current.connectionState,
      elapsedLabel: formatCallTimer(callElapsedSeconds(startedAtRef.current)),
      onAction: actionRef,
      onClose: handlePipClose,
    };
    try {
      let handle: PipHandle;
      if (documentPipAvailable()) {
        handle = await openDocumentPip(options);
      } else if (videoPipAvailable(hiddenVideoRef.current)) {
        handle = await openVideoPip(hiddenVideoRef.current!, options);
      } else {
        throw new Error('This browser does not support Picture-in-Picture for calls.');
      }
      pipHandleRef.current = handle;
      setPip({ open: true, mode: handle.kind, error: null });
      console.log('[call-engine] PiP opened', handle.kind);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not open Picture-in-Picture.';
      console.warn('[call-engine] PiP failed', message);
      setPip({ open: false, mode: null, error: message });
      return false;
    }
  }, [handlePipClose]);

  const returnToCall = useCallback(() => {
    const active = sessionRef.current;
    void closePipRef.current();
    if (!active) return;
    // Party rooms key off the client key (the party external id doubles as it).
    navigateRef.current(
      active.screen === 'party-room'
        ? screenPath('party-room', { partyId: active.clientKey })
        : screenPath(active.screen)
    );
    console.log('[call-engine] returned to full call', active.screen);
  }, []);
  const returnToCallRef = useRef(returnToCall);
  returnToCallRef.current = returnToCall;

  // The PiP "End call" button delegates to the host app so backend cleanup,
  // inbox logging and navigation happen exactly once.
  const endCallRef = useRef<() => void>(() => {});
  const registerEndCall = useCallback((handler: () => void) => {
    endCallRef.current = handler;
  }, []);

  const retryMedia = useCallback(async () => {
    await rtcRef.current.stop();
    await rtcRef.current.start();
  }, []);

  const value = useMemo<CallEngineValue>(
    () => ({
      session,
      connectionState: rtc.connectionState,
      isConnected: rtc.isConnected,
      isMediaReady: rtc.isMediaReady,
      selfId: rtc.selfId,
      localStream: rtc.localStream,
      screenStream: rtc.screenStream,
      remoteStreams: rtc.remoteStreams,
      trackState: rtc.trackState,
      elapsedSec,
      elapsedLabel: formatCallTimer(elapsedSec),
      blockedAudioPeers,
      pipOpen: pip.open,
      pipMode: pip.mode,
      pipError: pip.error,
      startSession,
      endSession,
      toggleAudio: rtc.toggleAudio,
      toggleVideo: rtc.toggleVideo,
      startScreenShare: rtc.startScreenShare,
      stopScreenShare: rtc.stopScreenShare,
      retryMedia,
      openPip,
      closePip,
      returnToCall,
      unlockAudio,
      setAudioBlocked,
      registerEndCall,
      deafened,
      setDeafened,
    }),
    [
      session,
      rtc,
      elapsedSec,
      blockedAudioPeers,
      pip,
      deafened,
      startSession,
      endSession,
      retryMedia,
      openPip,
      closePip,
      returnToCall,
      unlockAudio,
      setAudioBlocked,
      registerEndCall,
    ]
  );

  return (
    <CallEngineContext.Provider value={value}>
      {children}
      <CallAudioHost
        streams={rtc.remoteStreams}
        participants={session?.participants ?? NO_PARTICIPANTS}
        unlockTick={audioUnlockTick}
        onBlockedChange={setAudioBlocked}
        muted={deafened}
      />
      <video
        ref={hiddenVideoRef}
        muted
        playsInline
        aria-hidden="true"
        className="pointer-events-none fixed h-px w-px opacity-0"
      />
    </CallEngineContext.Provider>
  );
}
