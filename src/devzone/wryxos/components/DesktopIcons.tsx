import React from 'react';
import { AppId, ContextMenuItem, DesktopIconState, IconColorConfig } from '../types/os';
import { resolveIconColor } from '../utils/osLogic';

interface DesktopIconsProps {
  icons: DesktopIconState[];
  iconColors: IconColorConfig;
  onOpenApp: (appId: AppId, arg?: string) => void;
  onMoveIcon: (id: string, x: number, y: number) => void;
  onOpenIconSettings: () => void;
  onShowContextMenu: (x: number, y: number, items: ContextMenuItem[]) => void;
}

export function DesktopIcons({
  icons,
  iconColors,
  onOpenApp,
  onMoveIcon,
  onOpenIconSettings,
  onShowContextMenu,
}: DesktopIconsProps) {
  const handleMouseDown = (ico: DesktopIconState, e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const ox = ico.x;
    const oy = ico.y;

    const onMove = (ev: MouseEvent) => {
      onMoveIcon(
        ico.id,
        Math.max(8, ox + (ev.clientX - sx)),
        Math.max(8, oy + (ev.clientY - sy))
      );
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div id="desktop-icons-layer" className="absolute inset-0 z-10 pointer-events-none">
      {icons.map((ico) => {
        const customColor = resolveIconColor(iconColors, ico.appId);
        return (
          <button
            key={ico.id}
            type="button"
            onDoubleClick={() => onOpenApp(ico.appId, ico.arg)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onOpenApp(ico.appId, ico.arg);
            }}
            onMouseDown={(e) => handleMouseDown(ico, e)}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onShowContextMenu(e.clientX, e.clientY, [
                { label: `Open ${ico.label}`, action: () => onOpenApp(ico.appId, ico.arg) },
                { label: 'Customize Icon Colors', action: onOpenIconSettings },
              ]);
            }}
            style={{ left: `${ico.x}px`, top: `${ico.y}px` }}
            className="pointer-events-auto absolute w-24 p-gutter-sm rounded-lg flex flex-col items-center gap-1 text-center hover:bg-light-surface-container-lowest/35 dark:hover:bg-dark-surface-container/45 transition-colors"
          >
            <div className="w-11 h-11 rounded-lg wryxos-glass bg-light-surface-container-lowest/75 dark:bg-dark-surface-container/85 border border-light-outline-variant/60 dark:border-dark-outline-variant/70 flex items-center justify-center shadow-sm">
              <span
                style={customColor ? { color: customColor } : undefined}
                className={`material-symbols-outlined text-[24px] ${
                  customColor ? '' : 'text-light-primary dark:text-dark-primary'
                }`}
              >
                {ico.icon}
              </span>
            </div>
            <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface drop-shadow-sm">
              {ico.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
