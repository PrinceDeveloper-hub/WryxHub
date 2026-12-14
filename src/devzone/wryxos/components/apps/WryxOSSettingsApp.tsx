import { APPS, WALLPAPERS } from '../../data/initialData';
import {
  AppId,
  IconColorConfig,
  IconColorPreset,
  ThemeMode,
  WallpaperKey,
  WidgetState,
} from '../../types/os';
import { ICON_COLOR_PRESETS, resolveIconColor } from '../../utils/osLogic';

interface WryxOSSettingsAppProps {
  activeCategory: string;
  theme: ThemeMode;
  iconColors: IconColorConfig;
  wallpaper: WallpaperKey;
  customWallpaperUrl: string | null;
  blurEnabled: boolean;
  matrixEnabled: boolean;
  brightness: number;
  wifi: boolean;
  bluetooth: boolean;
  airplane: boolean;
  firewallActive: boolean;
  dnd: boolean;
  widgets: WidgetState[];
  onSelectCategory: (cat: string) => void;
  onSetTheme: (mode: ThemeMode) => void;
  onSetIconPreset: (preset: IconColorPreset) => void;
  onSetCustomIconHex: (hex: string) => void;
  onSetAppIconColor: (appId: AppId, hex: string) => void;
  onResetAppIconColor: (appId: AppId) => void;
  onResetAllIconColors: () => void;
  onToggleBlur: () => void;
  onToggleMatrix: () => void;
  onSelectWallpaper: (key: WallpaperKey) => void;
  onTriggerCustomWallpaper: () => void;
  onChangeBrightness: (val: number) => void;
  onToggleSetting: (key: 'wifi' | 'bluetooth' | 'airplane' | 'firewallActive' | 'dnd') => void;
  onToggleWidget: (id: string) => void;
}

const CATEGORIES = [
  'Appearance',
  'Wallpapers',
  'Display',
  'Network',
  'Security',
  'Widgets',
  'About WryxOS',
];

export function WryxOSSettingsApp({
  activeCategory,
  theme,
  iconColors,
  wallpaper,
  customWallpaperUrl,
  blurEnabled,
  matrixEnabled,
  brightness,
  wifi,
  bluetooth,
  airplane,
  firewallActive,
  dnd,
  widgets,
  onSelectCategory,
  onSetTheme,
  onSetIconPreset,
  onSetCustomIconHex,
  onSetAppIconColor,
  onResetAppIconColor,
  onResetAllIconColors,
  onToggleBlur,
  onToggleMatrix,
  onSelectWallpaper,
  onTriggerCustomWallpaper,
  onChangeBrightness,
  onToggleSetting,
  onToggleWidget,
}: WryxOSSettingsAppProps) {
  const overrideCount = Object.keys(iconColors.perApp).length;
  const hasAnyCustomization = iconColors.preset !== 'default' || overrideCount > 0;
  return (
    <div className="flex flex-1 overflow-hidden">
      <aside className="w-44 hidden sm:flex flex-col gap-1 p-gutter-md bg-light-surface-container-low/70 dark:bg-dark-surface-container/60 border-r border-light-outline-variant/50 dark:border-dark-outline-variant/50 overflow-y-auto wryxos-scroll shrink-0">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onSelectCategory(c)}
            className={`px-gutter-sm py-1.5 rounded-DEFAULT text-left font-label text-label-lg transition-colors ${
              activeCategory === c
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                : 'hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'
            }`}
          >
            {c}
          </button>
        ))}
      </aside>

      <div className="flex-1 p-gutter-lg overflow-y-auto wryxos-scroll space-y-gutter-lg">
        {/* Mobile category bar */}
        <div className="flex sm:hidden gap-1 overflow-x-auto wryxos-scroll pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onSelectCategory(c)}
              className={`px-gutter-sm py-1 rounded-DEFAULT font-label text-label-sm whitespace-nowrap ${
                activeCategory === c
                  ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                  : 'bg-light-surface-container dark:bg-dark-surface-container'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <h2 className="font-headline text-headline-md">{activeCategory}</h2>

        {activeCategory === 'Appearance' && (
          <div className="space-y-gutter-lg">
            {/* System Theme */}
            <div className="space-y-gutter-sm">
              <div className="font-label text-label-lg">System Theme Mode</div>
              <div className="grid grid-cols-3 gap-gutter-md">
                {(['dark', 'cyber', 'light'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSetTheme(m)}
                    className={`p-gutter-md rounded-lg border text-center capitalize font-label text-label-lg transition-colors ${
                      theme === m
                        ? 'border-light-primary bg-light-primary/10 dark:border-cyber-neon dark:bg-cyber-neon/15'
                        : 'border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container'
                    }`}
                  >
                    {m} Mode
                  </button>
                ))}
              </div>
            </div>

            {/* Global Icon Color Palette */}
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/50 space-y-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-label text-label-lg">Icon Color Theme</div>
                  <div className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Customize icon tint across the desktop, dock, launcher, and file folders.
                  </div>
                </div>
                {hasAnyCustomization && (
                  <button
                    type="button"
                    onClick={onResetAllIconColors}
                    className="px-gutter-sm py-1 rounded-DEFAULT bg-light-surface-container-high dark:bg-dark-surface-container-high hover:opacity-85 font-label text-label-sm shrink-0"
                  >
                    Reset All
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                {ICON_COLOR_PRESETS.map((preset) => {
                  const isSelected = iconColors.preset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSetIconPreset(preset.id)}
                      className={`flex items-center gap-gutter-sm px-gutter-sm py-2 rounded-lg border text-left transition-colors ${
                        isSelected
                          ? 'border-light-primary bg-light-primary/10 dark:border-cyber-neon dark:bg-cyber-neon/15'
                          : 'border-light-outline-variant/50 dark:border-dark-outline-variant/60 bg-light-surface-container-lowest/60 dark:bg-dark-surface-container-low/60 hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'
                      }`}
                    >
                      <span
                        style={{ background: preset.swatch }}
                        className="w-4 h-4 rounded-full shrink-0 border border-black/15 dark:border-white/20"
                      />
                      <span className="font-label text-label-sm truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Custom Hex Color Picker */}
              <div
                className={`flex flex-wrap items-center justify-between gap-gutter-sm p-gutter-sm rounded-lg border transition-colors ${
                  iconColors.preset === 'custom'
                    ? 'border-light-primary bg-light-primary/10 dark:border-cyber-neon dark:bg-cyber-neon/10'
                    : 'border-light-outline-variant/40 dark:border-dark-outline-variant/50 bg-light-surface-container-lowest/40 dark:bg-dark-surface-container-low/40'
                }`}
              >
                <div className="flex items-center gap-gutter-sm">
                  <label className="relative flex items-center cursor-pointer">
                    <input
                      type="color"
                      aria-label="Custom icon color picker"
                      value={iconColors.customHex}
                      onChange={(e) => onSetCustomIconHex(e.target.value)}
                      className="w-8 h-8 rounded-md cursor-pointer bg-transparent border border-light-outline-variant dark:border-dark-outline-variant p-0.5"
                    />
                  </label>
                  <div>
                    <div className="font-label text-label-sm">Custom Accent Color</div>
                    <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {iconColors.customHex.toUpperCase()}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSetCustomIconHex(iconColors.customHex)}
                  className={`px-gutter-md py-1 rounded-DEFAULT font-label text-label-sm transition-colors ${
                    iconColors.preset === 'custom'
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container-high dark:bg-dark-surface-container-high hover:opacity-85'
                  }`}
                >
                  {iconColors.preset === 'custom' ? 'Active' : 'Use Custom'}
                </button>
              </div>
            </div>

            {/* Per-App Icon Overrides */}
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/50 space-y-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="font-label text-label-lg">Per-App Icon Colors</div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {overrideCount > 0 ? `${overrideCount} custom` : 'Using theme'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-xs">
                {APPS.map((app) => {
                  const override = iconColors.perApp[app.id];
                  const activeColor = resolveIconColor(iconColors, app.id);
                  const pickerValue = override || activeColor || '#A1C9FF';
                  return (
                    <div
                      key={app.id}
                      className="flex items-center justify-between gap-1.5 px-gutter-sm py-1.5 rounded-DEFAULT bg-light-surface-container-lowest/60 dark:bg-dark-surface-container-low/65 border border-light-outline-variant/40 dark:border-dark-outline-variant/45"
                    >
                      <div className="flex items-center gap-gutter-xs min-w-0">
                        <span
                          style={activeColor ? { color: activeColor } : undefined}
                          className={`material-symbols-outlined text-[18px] shrink-0 ${
                            activeColor ? '' : app.color
                          }`}
                        >
                          {app.icon}
                        </span>
                        <span className="font-label text-label-sm truncate">
                          {app.name.replace(/^WryxOS\s+/, '')}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="color"
                          aria-label={`Color for ${app.name}`}
                          title={`Pick custom color for ${app.name}`}
                          value={pickerValue}
                          onChange={(e) => onSetAppIconColor(app.id, e.target.value)}
                          className="w-5 h-5 rounded-sm cursor-pointer bg-transparent border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-0"
                        />
                        {override && (
                          <button
                            type="button"
                            onClick={() => onResetAppIconColor(app.id)}
                            aria-label={`Reset ${app.name} icon color`}
                            title="Reset app color"
                            className="p-0.5 rounded-sm hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
                          >
                            <span className="material-symbols-outlined text-[13px]">refresh</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Frosted Glass Blur */}
            <div className="flex items-center justify-between p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="font-body text-body-md">Frosted Glass Blur Effects</span>
              <button
                type="button"
                onClick={onToggleBlur}
                className={`px-gutter-md py-1 rounded-full font-label text-label-sm ${
                  blurEnabled
                    ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                }`}
              >
                {blurEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>
        )}

        {activeCategory === 'Wallpapers' && (
          <div className="space-y-gutter-md">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              {(Object.entries(WALLPAPERS) as [WallpaperKey, (typeof WALLPAPERS)[WallpaperKey]][]).map(
                ([k, wp]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => onSelectWallpaper(k)}
                    className={`rounded-lg overflow-hidden border-2 text-left transition-colors ${
                      wallpaper === k && !customWallpaperUrl
                        ? 'border-light-primary dark:border-cyber-neon'
                        : 'border-transparent'
                    }`}
                  >
                    <img
                      src={wp.src}
                      alt={wp.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-24 object-cover"
                    />
                    <div className="p-gutter-xs font-label text-label-sm bg-light-surface-container-low dark:bg-dark-surface-container">
                      {wp.name}
                    </div>
                  </button>
                )
              )}
            </div>
            <button
              type="button"
              onClick={onTriggerCustomWallpaper}
              className="px-gutter-lg py-gutter-sm rounded-md bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg"
            >
              Upload Custom Wallpaper
            </button>
          </div>
        )}

        {activeCategory === 'Display' && (
          <div className="space-y-gutter-md">
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container space-y-gutter-sm">
              <div className="flex items-center justify-between font-label text-label-lg">
                <span>Display Brightness</span>
                <span className="font-mono tabular-nums">{brightness}%</span>
              </div>
              <input
                type="range"
                aria-label="Display Brightness"
                min={40}
                max={100}
                value={brightness}
                onChange={(e) => onChangeBrightness(Number(e.target.value))}
                className="w-full accent-light-primary dark:accent-dark-primary"
              />
            </div>
            <div className="flex items-center justify-between p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="font-body text-body-md">Cyber Matrix Rain Overlay</span>
              <button
                type="button"
                onClick={onToggleMatrix}
                className={`px-gutter-md py-1 rounded-full font-label text-label-sm ${
                  matrixEnabled
                    ? 'bg-cyber-neon text-dark-on-tertiary'
                    : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                }`}
              >
                {matrixEnabled ? 'Active' : 'Off'}
              </button>
            </div>
          </div>
        )}

        {activeCategory === 'Network' && (
          <div className="space-y-gutter-sm">
            {[
              { key: 'wifi' as const, label: 'Wi-Fi (WryxOSNet-5G)', val: wifi },
              { key: 'bluetooth' as const, label: 'Bluetooth Radio', val: bluetooth },
              { key: 'airplane' as const, label: 'Airplane Mode', val: airplane },
            ].map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container"
              >
                <span className="font-label text-label-lg">{row.label}</span>
                <button
                  type="button"
                  onClick={() => onToggleSetting(row.key)}
                  className={`px-gutter-md py-1 rounded-full font-label text-label-sm ${
                    row.val
                      ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                  }`}
                >
                  {row.val ? 'On' : 'Off'}
                </button>
              </div>
            ))}
          </div>
        )}

        {activeCategory === 'Security' && (
          <div className="space-y-gutter-sm">
            <div className="flex items-center justify-between p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="font-label text-label-lg">Zero-Trust Firewall</span>
              <button
                type="button"
                onClick={() => onToggleSetting('firewallActive')}
                className={`px-gutter-md py-1 rounded-full font-label text-label-sm ${
                  firewallActive
                    ? 'bg-cyber-neon text-dark-on-tertiary'
                    : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                }`}
              >
                {firewallActive ? 'Enforced' : 'Paused'}
              </button>
            </div>
            <div className="flex items-center justify-between p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
              <span className="font-label text-label-lg">Do Not Disturb</span>
              <button
                type="button"
                onClick={() => onToggleSetting('dnd')}
                className={`px-gutter-md py-1 rounded-full font-label text-label-sm ${
                  dnd
                    ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                }`}
              >
                {dnd ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          </div>
        )}

        {activeCategory === 'Widgets' && (
          <div className="space-y-gutter-sm">
            {widgets.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container"
              >
                <span className="font-label text-label-lg">{w.title}</span>
                <button
                  type="button"
                  onClick={() => onToggleWidget(w.id)}
                  className={`px-gutter-md py-1 rounded-full font-label text-label-sm ${
                    w.visible
                      ? 'bg-cyber-neon text-dark-on-tertiary'
                      : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                  }`}
                >
                  {w.visible ? 'Visible' : 'Hidden'}
                </button>
              </div>
            ))}
          </div>
        )}

        {activeCategory === 'About WryxOS' && (
          <div className="p-gutter-lg rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container space-y-gutter-sm">
            <div className="font-headline text-title-lg">WryxOS 2.6.0 LTS</div>
            <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Tagline: &ldquo;Beyond the Interface.&rdquo;
            </div>
            <div className="font-body text-body-md">
              Kernel: WryxOSKernel 6.12.4 • Architecture: x86_64 • Enclave: Verified
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
