//! WryxOpen — file associations and open-with dispatch.
//!
//! Maps a WryxFS path to the application that should open it. The desktop shell
//! registers the actual open handler (App.tsx) so this module stays DOM-free.

export interface FileAssociation {
  extensions: string[];
  appId: string;
  label: string;
}

export const FILE_ASSOCIATIONS: FileAssociation[] = [
  {
    extensions: [
      '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.md', '.txt',
      '.css', '.html', '.xml', '.rs', '.toml', '.yaml', '.yml', '.env', '.log',
    ],
    appId: 'editor',
    label: 'WryxCode',
  },
  {
    extensions: ['.sh', '.bash', '.zsh'],
    appId: 'terminal',
    label: 'Wryxterm',
  },
];

export function extensionOf(path: string): string {
  const clean = path.split(/[?#]/)[0];
  const base = clean.slice(clean.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot).toLowerCase();
}

export function getAssociationForPath(path: string): FileAssociation | null {
  const ext = extensionOf(path);
  if (!ext) return null;
  return FILE_ASSOCIATIONS.find((assoc) => assoc.extensions.includes(ext)) ?? null;
}

export function getDefaultAppForPath(path: string): string | null {
  return getAssociationForPath(path)?.appId ?? null;
}

export type OpenPathHandler = (path: string, appId: string) => Promise<boolean>;

let openHandler: OpenPathHandler | null = null;

export function registerOpenPathHandler(handler: OpenPathHandler): () => void {
  openHandler = handler;
  return () => {
    if (openHandler === handler) openHandler = null;
  };
}

export interface OpenPathResult {
  ok: boolean;
  path: string;
  appId?: string;
  error?: string;
}

export async function openPath(path: string, appId?: string): Promise<OpenPathResult> {
  const targetApp = appId ?? getDefaultAppForPath(path);
  if (!targetApp) {
    return { ok: false, path, error: `No application is associated with ${path}` };
  }
  if (!openHandler) {
    return { ok: false, path, appId: targetApp, error: 'No WryxOpen handler is registered' };
  }
  try {
    const ok = await openHandler(path, targetApp);
    return ok
      ? { ok: true, path, appId: targetApp }
      : { ok: false, path, appId: targetApp, error: `Could not open ${path} in ${targetApp}` };
  } catch (error) {
    return { ok: false, path, appId: targetApp, error: error instanceof Error ? error.message : String(error) };
  }
}
