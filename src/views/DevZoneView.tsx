import { useCallback, useEffect, useRef, useState } from 'react';
import WryxOS from '@/devzone/wryxos/App';
import { BootScreen } from '@/devzone/wryxos/components/BootScreen';
import type { BootMode } from '@/devzone/wryxos/system/bootPreferences';

export function DevZoneView({ onClose }: { onClose?: () => void }) {
  const [session, setSession] = useState<{ mode: BootMode } | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);

  const handleReady = useCallback((mode: BootMode) => {
    setSession({ mode });
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const node = shellRef.current;
    if (!node) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await node.requestFullscreen();
      }
    } catch {
    }
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'F11') return;
      event.preventDefault();
      void toggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [toggleFullscreen]);

  const exit = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    onClose?.();
  }, [onClose]);

  return (
    <div
      ref={shellRef}
      data-devzone-shell
      className="fixed inset-0 z-50 flex flex-col bg-dark-surface-container-lowest"
    >
      {session ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <WryxOS onQuit={exit} bootMode={session.mode} />
        </div>
      ) : (
        <BootScreen onReady={handleReady} onCancel={exit} />
      )}
    </div>
  );
}
