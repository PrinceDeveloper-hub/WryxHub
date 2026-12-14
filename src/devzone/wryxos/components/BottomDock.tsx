import { APPS } from '../data/initialData';
import { AppId, ContextMenuItem, IconColorConfig, WindowState } from '../types/os';
import { resolveIconColor } from '../utils/osLogic';

interface BottomDockProps {
  windows: WindowState[];
  iconColors: IconColorConfig;
  onOpenApp: (appId: AppId) => void;
  onCloseWindow: (winId: string) => void;
  onOpenIconSettings: () => void;
  onShowContextMenu: (x: number, y: number, items: ContextMenuItem[]) => void;
}

export function BottomDock({
  windows,
  iconColors,
  onOpenApp,
  onCloseWindow,
  onOpenIconSettings,
  onShowContextMenu,
}: BottomDockProps) {
  return (
    <div className="relative z-40 pb-gutter-md flex justify-center pointer-events-none shrink-0">
      <nav
        id="bottom-dock"
        aria-label="Application Dock"
        className="pointer-events-auto flex items-end gap-gutter-xs sm:gap-gutter-sm px-gutter-md py-gutter-sm rounded-xl wryxos-glass bg-light-surface-container-lowest/75 dark:bg-dark-surface-container-low/85 border border-light-outline-variant/60 dark:border-dark-outline-variant/70 shadow-xl max-w-[96vw] overflow-x-auto wryxos-scroll"
      >
        {APPS.map((app) => {
          const win = windows.find((w) => w.appId === app.id);
          const isRunning = !!win;
          const isMin = !!win?.minimized;
          const customColor = resolveIconColor(iconColors, app.id);

          return (
            <button
              key={app.id}
              type="button"
              title={app.name}
              aria-label={app.name}
              onClick={() => onOpenApp(app.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const items: ContextMenuItem[] = [
                  {
                    label: isRunning ? `Focus ${app.name}` : `Open ${app.name}`,
                    action: () => onOpenApp(app.id),
                  },
                  {
                    label: 'Customize Icon Colors',
                    action: onOpenIconSettings,
                  },
                ];
                if (win) {
                  items.push({
                    label: 'Close Window',
                    action: () => onCloseWindow(win.id),
                  });
                }
                onShowContextMenu(e.clientX, e.clientY, items);
              }}
              className="dock-item relative flex flex-col items-center justify-center w-11 h-11 rounded-lg bg-light-surface-container-low/90 dark:bg-dark-surface-container-high/90 border border-light-outline-variant/50 dark:border-dark-outline-variant/50 shadow-sm shrink-0"
            >
              <span
                style={customColor ? { color: customColor } : undefined}
                className={`material-symbols-outlined text-[24px] ${customColor ? '' : app.color}`}
              >
                {app.icon}
              </span>
              {isRunning && (
                <span
                  style={!isMin && customColor ? { backgroundColor: customColor } : undefined}
                  className={`absolute -bottom-1.5 w-1.5 h-1.5 rounded-full ${
                    isMin
                      ? 'bg-light-outline dark:bg-dark-outline'
                      : customColor
                        ? ''
                        : 'bg-light-primary dark:bg-cyber-neon'
                  }`}
                />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
