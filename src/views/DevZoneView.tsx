import { useEffect, useRef } from 'react';
import { mountRustApp } from '@/devzone/wasmBridge';

/**
 * WryxOS Dev Zone. The screens (boot, hub, OS desktop) are rendered by the Rust
 * WebAssembly module in `public/wryxos_web.wasm`; the bridge patches the HTML
 * into this host and forwards clicks, inputs and form submits back to Rust.
 */
export function DevZoneView() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    // Mount into a fresh child, so the bridge's event listeners go away with
    // the node when this view unmounts.
    const mount = document.createElement('div');
    mount.className = 'flex flex-col min-w-0 flex-1';
    host.appendChild(mount);

    let destroy: (() => void) | null = null;
    let cancelled = false;

    // Show the boot page and its loading bar, then enter the OS desktop.
    mountRustApp(mount, { autoLaunchMs: 600 })
      .then((teardown) => {
        if (cancelled) {
          teardown();
          return;
        }
        destroy = teardown;
      })
      .catch((error: unknown) => {
        mount.innerHTML = `<main class="min-h-full flex items-center justify-center p-gutter-xl text-center">
          <div class="max-w-md rounded-2xl p-gutter-xl bg-dark-surface-container-low clay-panel">
            <h1 class="font-display text-headline-md mb-2">Failed to start WryxOS</h1>
            <p class="font-mono text-mono-sm text-dark-error" data-error></p>
          </div>
        </main>`;
        const message = mount.querySelector('[data-error]');
        if (message) message.textContent = String(error);
      });

    return () => {
      cancelled = true;
      destroy?.();
      mount.remove();
    };
  }, []);

  return <div ref={hostRef} className="min-w-0 flex-1 flex flex-col min-h-0" />;
}
