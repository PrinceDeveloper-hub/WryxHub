import type { JitsiRoomConfig } from '../../types';

/**
 * Thin wrapper around Jitsi Meet's External API. The script is loaded from the
 * self-hosted domain supplied by Convex; the JWT is minted server-side and
 * expires quickly. No credentials are stored in the browser beyond the short-lived token.
 *
 * Command/event names follow the current Jitsi Meet IFrame API handbook:
 * https://jitsi.github.io/handbook/docs/dev-guide/dev-guide-iframe/
 */

type JitsiInstance = {
  addListener: (event: string, listener: (payload: unknown) => void) => void;
  removeListener?: (event: string, listener: (payload: unknown) => void) => void;
  executeCommand: (command: string, ...args: unknown[]) => void;
  getSupportedCommands?: () => string[];
  getNumberOfParticipants?: () => number;
  getParticipantsInfo?: () => unknown[];
  dispose: () => void;
};

declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (
      domain: string,
      options: Record<string, unknown>,
    ) => JitsiInstance;
  }
}

export interface JitsiCaller {
  name: string;
  email?: string;
}

export interface JitsiMeetingApi {
  on: (event: string, listener: (payload: unknown) => void) => void;
  executeCommand: (command: string, ...args: unknown[]) => void;
  supports: (command: string) => boolean;
  getParticipantCount: () => number | null;
  dispose: () => void;
}

export interface CreateJitsiMeetingInput {
  container: HTMLElement;
  config: JitsiRoomConfig;
  caller: JitsiCaller;
}

const scriptPromises = new Map<string, Promise<void>>();

function isValidDomain(domain: string) {
  return /^[a-z0-9][a-z0-9.-]*(?::\d{1,5})?$/i.test(domain);
}

function loadExternalApi(domain: string) {
  if (window.JitsiMeetExternalAPI) return Promise.resolve();
  const cached = scriptPromises.get(domain);
  if (cached) return cached;

  const promise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-jitsi-domain="${domain}"]`,
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Could not load the Jitsi Meet script.')),
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = `https://${domain}/external_api.js`;
    script.async = true;
    script.dataset.jitsiDomain = domain;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      scriptPromises.delete(domain);
      reject(new Error(`Could not reach the self-hosted Jitsi server at ${domain}.`));
    };
    document.head.appendChild(script);
  });

  scriptPromises.set(domain, promise);
  return promise;
}

export async function createJitsiMeeting({
  container,
  config,
  caller,
}: CreateJitsiMeetingInput): Promise<JitsiMeetingApi> {
  if (!config.configured || !config.domain || !config.token) {
    throw new Error(config.reason === 'jitsi-secret-missing'
      ? 'JITSI_JWT_SECRET is missing from the Convex deployment.'
      : 'Self-hosted Jitsi is not configured for this deployment.');
  }
  if (!isValidDomain(config.domain)) {
    throw new Error('The configured Jitsi domain is invalid.');
  }

  await loadExternalApi(config.domain);
  const ExternalApi = window.JitsiMeetExternalAPI;
  if (!ExternalApi) throw new Error('Jitsi Meet failed to initialize.');

  // Jitsi takes identity through `userInfo` and all meeting overrides through
  // `configOverwrite`; top-level displayName/email/toolbarButtons are ignored.
  const instance = new ExternalApi(config.domain, {
    roomName: config.roomName,
    parentNode: container,
    width: '100%',
    height: '100%',
    jwt: config.token,
    userInfo: {
      displayName: caller.name || 'Guest',
      email: caller.email,
    },
    configOverwrite: {
      subject: config.title,
      prejoinPageEnabled: false,
      disableDeepLinking: true,
      startWithAudioMuted: config.startWithAudioMuted,
      startWithVideoMuted: config.startWithVideoMuted,
      toolbarButtons: [
        'microphone',
        'camera',
        'desktop',
        'chat',
        'participants-pane',
        'tileview',
        'raisehand',
        'settings',
        'fullscreen',
        'hangup',
      ],
    },
  });

  const listeners: { event: string; listener: (payload: unknown) => void }[] = [];
  let disposed = false;
  const supported = () => {
    try {
      return instance.getSupportedCommands?.() ?? [];
    } catch {
      return [];
    }
  };

  return {
    on(event, listener) {
      instance.addListener(event, listener);
      listeners.push({ event, listener });
    },
    executeCommand(command, ...args) {
      if (!disposed) instance.executeCommand(command, ...args);
    },
    supports(command) {
      const commands = supported();
      // Older deployments may not expose getSupportedCommands; fall back to
      // running the command and letting Jitsi ignore unknown ones.
      return commands.length === 0 || commands.includes(command);
    },
    getParticipantCount() {
      try {
        const count = instance.getNumberOfParticipants?.();
        if (typeof count === 'number') return count;
        const info = instance.getParticipantsInfo?.();
        return Array.isArray(info) ? info.length : null;
      } catch {
        return null;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const { event, listener } of listeners) {
        instance.removeListener?.(event, listener);
      }
      listeners.length = 0;
      instance.dispose();
    },
  };
}

/** Set local audio mute, using whichever command the deployment supports. */
export function setJitsiAudioMuted(api: JitsiMeetingApi, muted: boolean) {
  if (api.supports('setAudioMuted')) api.executeCommand('setAudioMuted', muted);
  else api.executeCommand('toggleAudio');
}

/** Set local camera mute, using whichever command the deployment supports. */
export function setJitsiVideoMuted(api: JitsiMeetingApi, muted: boolean) {
  if (api.supports('setVideoMuted')) api.executeCommand('setVideoMuted', muted);
  else api.executeCommand('toggleVideo');
}

/** Start/stop local screen share (documented command name). */
export function toggleJitsiScreenShare(api: JitsiMeetingApi) {
  api.executeCommand('toggleShareScreen');
}

/** Raise/lower hand (documented command name). */
export function toggleJitsiHand(api: JitsiMeetingApi) {
  api.executeCommand('toggleRaiseHand');
}
