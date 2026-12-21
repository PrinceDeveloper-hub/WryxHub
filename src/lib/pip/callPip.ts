import { PIP_HEIGHT, PIP_WIDTH } from '@/utils/callSession';

/**
 * Browser-level Picture-in-Picture for calls.
 *
 * Document PiP is preferred: it is a real always-on-top window with our own
 * DOM, so voice-only calls get a useful compact tile too. The standard video
 * PiP API is the fallback; for voice-only calls we draw a canvas and capture
 * it as a video stream because video PiP cannot show an audio-only stream.
 *
 * Remote audio is NEVER played from a PiP element. The main document keeps one
 * set of <audio> elements (CallAudioHost), so opening/closing PiP cannot
 * duplicate audio or mute the call.
 */

export type PipAction = 'toggle-audio' | 'toggle-camera' | 'return-to-call' | 'end-call';

export interface PipOpenOptions {
  name: string;
  initials: string;
  avatar?: string;
  kind: 'voice' | 'video';
  remoteStream: MediaStream | null;
  localStream: MediaStream | null;
  audioEnabled: boolean;
  cameraEnabled: boolean;
  connectionState: string;
  elapsedLabel: string;
  onAction: (action: PipAction) => void;
  onClose: () => void;
}

export interface PipHandle {
  kind: 'document' | 'video';
  close: () => Promise<void>;
  update: (patch: Partial<PipOpenOptions>) => void;
}

interface DocumentPipWindow extends Window {
  document: Document;
  close: () => void;
}

interface DocumentPipApi {
  requestWindow(options?: { width?: number; height?: number }): Promise<DocumentPipWindow>;
}

function documentPipApi(): DocumentPipApi | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as Window & { documentPictureInPicture?: DocumentPipApi })
    .documentPictureInPicture;
  return typeof candidate?.requestWindow === 'function' ? candidate : null;
}

export function documentPipAvailable(): boolean {
  return documentPipApi() !== null;
}

export function videoPipAvailable(video: HTMLVideoElement | null): boolean {
  if (!video || typeof window === 'undefined') return false;
  const enabled = (document as Document & { pictureInPictureEnabled?: boolean })
    .pictureInPictureEnabled;
  return enabled !== false && typeof video.requestPictureInPicture === 'function';
}

const PIP_CSS = `
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; }
  body { background: #0b0d1a; color: #f4f2ff; font-family: Inter, system-ui, sans-serif; }
  .stage { position: relative; width: 100vw; height: 100vh; border-radius: 14px; overflow: hidden;
           background: radial-gradient(circle at 25% 15%, #312e81 0%, #0b0d1a 65%); }
  #remote { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; }
  #remote.visible { opacity: 1; }
  .voice { position: absolute; inset: 0 0 40px; display: flex; flex-direction: column;
           align-items: center; justify-content: center; gap: 6px; }
  .voice.hidden { display: none; }
  .avatar { width: 56px; height: 56px; border-radius: 999px; display: flex; align-items: center;
            justify-content: center; font-size: 20px; font-weight: 700; color: #ede9fe;
            background: linear-gradient(135deg, #7c3aed, #2563eb); box-shadow: 0 0 0 3px #a78bfa55; }
  .avatar img { width: 100%; height: 100%; border-radius: inherit; object-fit: cover; }
  .who { font-size: 13px; font-weight: 600; max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .timer { font-size: 11px; color: #c4b5fd; font-variant-numeric: tabular-nums; }
  .topbar { position: absolute; left: 8px; top: 8px; display: flex; align-items: center; gap: 6px;
            padding: 3px 8px; border-radius: 999px; background: #0b0d1acc; font-size: 11px; }
  .dot { width: 7px; height: 7px; border-radius: 999px; background: #a78bfa; }
  .dot.connected { background: #34d399; }
  .dot.failed { background: #f87171; }
  .local { position: absolute; right: 8px; top: 8px; width: 84px; height: 54px; border-radius: 8px;
           overflow: hidden; border: 1px solid #a78bfa88; background: #111827; }
  .local.hidden { display: none; }
  #localvideo { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
  .controls { position: absolute; inset: auto 0 0; height: 40px; display: flex; align-items: center;
              justify-content: center; gap: 8px; background: #0b0d1aee; }
  button { width: 30px; height: 30px; border: 0; border-radius: 999px; cursor: pointer;
           color: #ede9fe; background: #312e81; font-size: 14px; line-height: 30px; padding: 0; }
  button:hover { background: #4c1d95; }
  button.off { background: #7f1d1d; }
  button.end { background: #b91c1c; }
`;

function button(
  doc: Document,
  label: string,
  title: string,
  action: PipAction,
  onAction: (action: PipAction) => void,
  className = ''
): HTMLButtonElement {
  const el = doc.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.title = title;
  el.setAttribute('aria-label', title);
  if (className) el.className = className;
  el.addEventListener('click', () => onAction(action));
  return el;
}

function attachStream(video: HTMLVideoElement, stream: MediaStream | null, hasVideo: boolean) {
  video.muted = true; // one audio path only: CallAudioHost in the main document
  video.autoplay = true;
  video.playsInline = true;
  if (hasVideo && stream) {
    video.srcObject = stream;
    void video.play().catch((error: unknown) => {
      console.warn('[pip] video playback failed', error);
    });
  }
}

export async function openDocumentPip(options: PipOpenOptions): Promise<PipHandle> {
  const api = documentPipApi();
  if (!api) throw new Error('Document Picture-in-Picture is not available in this browser.');
  const win = await api.requestWindow({ width: PIP_WIDTH, height: PIP_HEIGHT });
  const doc = win.document;
  doc.title = 'WryxHub call';

  const style = doc.createElement('style');
  style.textContent = PIP_CSS;
  doc.head.appendChild(style);

  const stage = doc.createElement('div');
  stage.className = 'stage';
  const remote = doc.createElement('video');
  remote.id = 'remote';
  const voice = doc.createElement('div');
  voice.className = 'voice';
  const avatar = doc.createElement('div');
  avatar.className = 'avatar';
  const who = doc.createElement('span');
  who.className = 'who';
  const timer = doc.createElement('span');
  timer.className = 'timer';
  voice.append(avatar, who, timer);
  const topbar = doc.createElement('div');
  topbar.className = 'topbar';
  const dot = doc.createElement('span');
  dot.className = 'dot';
  const status = doc.createElement('span');
  topbar.append(dot, status);
  const localWrap = doc.createElement('div');
  localWrap.className = 'local';
  const local = doc.createElement('video');
  local.id = 'localvideo';
  localWrap.appendChild(local);
  const controls = doc.createElement('div');
  controls.className = 'controls';
  const micBtn = button(doc, '🎙', 'Toggle microphone', 'toggle-audio', options.onAction);
  const camBtn = button(doc, '📷', 'Toggle camera', 'toggle-camera', options.onAction);
  const backBtn = button(doc, '⤢', 'Return to full call', 'return-to-call', options.onAction);
  const endBtn = button(doc, '✕', 'End call', 'end-call', options.onAction, 'end');
  controls.append(micBtn, camBtn, backBtn, endBtn);
  stage.append(remote, voice, topbar, localWrap, controls);
  doc.body.appendChild(stage);

  let closed = false;
  let current = { ...options };

  const render = (patch: Partial<PipOpenOptions> = {}) => {
    current = { ...current, ...patch };
    const remoteHasVideo = Boolean(
      current.remoteStream?.getVideoTracks().some((track) => track.readyState === 'live')
    );
    const localHasVideo = Boolean(
      current.localStream?.getVideoTracks().some((track) => track.readyState === 'live')
    );
    remote.classList.toggle('visible', remoteHasVideo);
    voice.classList.toggle('hidden', remoteHasVideo);
    localWrap.classList.toggle('hidden', !localHasVideo);
    if (remoteHasVideo && remote.srcObject !== current.remoteStream) {
      attachStream(remote, current.remoteStream, true);
    }
    if (localHasVideo && local.srcObject !== current.localStream) {
      attachStream(local, current.localStream, true);
    }
    who.textContent = current.name || 'Remote participant';
    timer.textContent = current.elapsedLabel;
    status.textContent = current.connectionState === 'connected' ? 'Connected' : 'Connecting…';
    dot.className = `dot ${current.connectionState === 'connected' ? 'connected' : current.connectionState === 'failed' ? 'failed' : ''}`;
    micBtn.className = current.audioEnabled ? '' : 'off';
    camBtn.className = current.cameraEnabled ? '' : 'off';

    avatar.replaceChildren();
    if (current.avatar) {
      const image = doc.createElement('img');
      image.src = current.avatar;
      image.alt = '';
      avatar.appendChild(image);
    } else {
      avatar.textContent = current.initials || '?';
    }
  };
  render(options);

  let closeNotified = false;
  const notifyClose = () => {
    if (closeNotified) return;
    closeNotified = true;
    options.onClose();
  };
  win.addEventListener('pagehide', notifyClose);

  return {
    kind: 'document',
    close: async () => {
      if (closed) return;
      closed = true;
      win.removeEventListener('pagehide', notifyClose);
      try {
        win.close();
      } finally {
        notifyClose();
      }
    },
    update: (patch) => {
      if (!closed) render(patch);
    },
  };
}

/** Draws a compact voice-only tile for browsers that only support video PiP. */
function startVoiceCanvas(options: PipOpenOptions): {
  stream: MediaStream;
  redraw: () => void;
  stop: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = PIP_WIDTH;
  canvas.height = PIP_HEIGHT;
  const ctx = canvas.getContext('2d');
  const draw = () => {
    if (!ctx) return;
    const gradient = ctx.createLinearGradient(0, 0, PIP_WIDTH, PIP_HEIGHT);
    gradient.addColorStop(0, '#312e81');
    gradient.addColorStop(1, '#0b0d1a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, PIP_WIDTH, PIP_HEIGHT);
    ctx.fillStyle = '#a78bfa';
    ctx.beginPath();
    ctx.arc(PIP_WIDTH / 2, 72, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b0d1a';
    ctx.font = 'bold 20px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(options.initials || '?', PIP_WIDTH / 2, 72);
    ctx.fillStyle = '#f4f2ff';
    ctx.font = '600 13px system-ui';
    ctx.fillText(options.name || 'Remote participant', PIP_WIDTH / 2, 122);
    ctx.fillStyle = '#c4b5fd';
    ctx.font = '11px system-ui';
    ctx.fillText(options.elapsedLabel, PIP_WIDTH / 2, 144);
  };
  draw();
  const timer = window.setInterval(draw, 1000);
  const stream = canvas.captureStream(1);
  return {
    stream,
    redraw: draw,
    stop: () => {
      window.clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
    },
  };
}

export async function openVideoPip(
  video: HTMLVideoElement,
  options: PipOpenOptions
): Promise<PipHandle> {
  if (!videoPipAvailable(video)) {
    throw new Error('Picture-in-Picture is not available in this browser.');
  }
  const remoteHasVideo = Boolean(
    options.remoteStream?.getVideoTracks().some((track) => track.readyState === 'live')
  );
  const voiceTile = remoteHasVideo ? null : startVoiceCanvas(options);
  video.muted = true;
  video.srcObject = remoteHasVideo ? options.remoteStream : voiceTile?.stream ?? null;
  await video.play();
  await video.requestPictureInPicture();

  let closed = false;
  let closeNotified = false;
  const notifyClose = () => {
    if (closeNotified) return;
    closeNotified = true;
    voiceTile?.stop();
    if (voiceTile && video.srcObject === voiceTile.stream) video.srcObject = null;
    options.onClose();
  };
  video.addEventListener('leavepictureinpicture', notifyClose, { once: true });

  return {
    kind: 'video',
    close: async () => {
      if (closed) return;
      closed = true;
      video.removeEventListener('leavepictureinpicture', notifyClose);
      if (document.pictureInPictureElement === video) {
        await document.exitPictureInPicture();
      }
      notifyClose();
    },
    update: (patch) => {
      // Video PiP has no interactive DOM. Redraw the voice tile (if any) and
      // remember labels; controls stay in the full call UI or Document PiP.
      if (patch.elapsedLabel) options.elapsedLabel = patch.elapsedLabel;
      if (patch.name) options.name = patch.name;
      voiceTile?.redraw();
    },
  };
}
