//! WryxPKG sources and settings views.
//!
//! Read-only source inspection and user preferences. Nothing here mutates
//! WryxOS packages or Ubuntu repositories outside the explicit actions.

import React, { useMemo, useState } from 'react';
import { checkLinuxSudo, getRegistryStatus } from '../../system';
import type { WryxPkgController } from './types';
import {
  EmptyState,
  ErrorNotice,
  formatPkgBytes,
  IndeterminateBar,
  Notice,
  OriginBadge,
  Panel,
  PkgButton,
  StatusPill,
} from './PkgUi';

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40 px-gutter-sm py-2">
      <div className="min-w-0">
        <div className="font-title text-title-xs text-dark-on-surface">{label}</div>
        <div className="font-body text-body-xs text-dark-on-surface-variant mt-0.5">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative w-9 h-5 rounded-full border transition-colors shrink-0 mt-0.5 ${
          checked
            ? 'bg-success/30 border-success/60'
            : 'bg-dark-surface-container-high border-dark-outline-variant/60'
        }`}
      >
        <span
          className={`absolute top-0.5 w-3.5 h-3.5 rounded-full transition-all ${
            checked ? 'left-[18px] bg-success' : 'left-0.5 bg-dark-on-surface-variant'
          }`}
        />
      </button>
    </div>
  );
}

export const SourcesView: React.FC<{ pkg: WryxPkgController }> = ({ pkg }) => {
  const registry = getRegistryStatus();
  const report = pkg.linuxReport;
  const env = report?.environment;
  const distro = report?.distro ?? null;
  const aptReady = Boolean(distro && env?.aptAvailable);

  const groupedSources = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const item of pkg.linuxSources) {
      const list = map.get(item.file) ?? [];
      list.push(item.line);
      map.set(item.file, list);
    }
    return Array.from(map.entries());
  }, [pkg.linuxSources]);

  return (
    <div className="flex flex-col gap-gutter-sm pb-gutter-sm">
      <Panel
        title="WryxOS Catalog Source"
        subtitle="The active catalog is bundled with WryxOS or fetched from an http(s) registry configured at build time."
        actions={
          <>
            <PkgButton small onClick={() => pkg.refreshCatalog(true)} disabled={pkg.catalogLoading}>
              {pkg.catalogLoading ? 'Refreshing…' : 'Refresh catalog'}
            </PkgButton>
            <PkgButton small variant="ghost" onClick={() => pkg.clearRegistryCacheAndRefresh()}>
              Clear cache & refresh
            </PkgButton>
          </>
        }
      >
        <div className="flex items-center gap-gutter-xs flex-wrap">
          <OriginBadge origin="wryxos" />
          <StatusPill tone={registry.source === 'remote' ? 'ok' : 'muted'}>
            {registry.source === 'remote' ? 'Remote registry' : 'Bundled catalog'}
          </StatusPill>
          <span className="font-mono text-mono-xs text-dark-on-surface-variant break-all">
            {registry.url ?? 'bundled://wryxos-pkg'}
          </span>
          <StatusPill tone="muted">{pkg.catalog.length} packages in active catalog</StatusPill>
        </div>
        {registry.lastError && (
          <ErrorNotice
            message={`Remote registry failed: ${registry.lastError}. The bundled catalog is active instead.`}
          />
        )}
        <Notice>
          Configure a remote registry with <span className="font-mono">VITE_WRYXPKG_REGISTRY_URL</span>. Only
          http(s) URLs are accepted. Every entry is sanitized, file paths are validated, and a package is only
          installed after its manifest and SHA-256 checksum pass verification. Unreachable remote registries fall
          back to the bundled catalog and the error is shown here.
        </Notice>
        <div className="flex flex-col gap-1 rounded bg-dark-surface-container-low border border-dark-outline-variant/40 px-gutter-sm py-2">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-title text-title-xs text-dark-on-surface">Bundled WryxOS catalog</span>
            <StatusPill tone="ok">Always available</StatusPill>
          </div>
          <span className="font-body text-body-xs text-dark-on-surface-variant">
            Contains the self-contained React applications bundled with WryxOS (Wryx Notes, Wryx Calculator,
            Wryx Tasks) with their manifests and screenshots.
          </span>
        </div>
      </Panel>

      <Panel
        title="Ubuntu APT Repositories"
        subtitle="WryxPKG shows the APT sources configured inside Ubuntu. Repository files are never rewritten from the browser."
        actions={
          aptReady ? (
            <>
              <PkgButton small onClick={() => pkg.refreshLinuxSources()} disabled={pkg.linuxSourcesLoading}>
                {pkg.linuxSourcesLoading ? 'Reading…' : pkg.linuxSourcesLoaded ? 'Refresh APT sources' : 'Load APT sources'}
              </PkgButton>
              <PkgButton
                small
                onClick={() =>
                  pkg.beginLinuxAction({
                    action: 'update_index',
                    distro: distro as string,
                    name: 'APT package index',
                  })
                }
              >
                Update APT index
              </PkgButton>
            </>
          ) : undefined
        }
      >
        {!report ? (
          <EmptyState
            icon="source"
            title="Ubuntu integration has not been checked"
            body="WryxPKG does not start WSL in the background. Check Ubuntu integration from the Linux Applications tab to inspect its APT repositories."
          />
        ) : !aptReady ? (
          <EmptyState
            icon="source"
            title="APT is not available in this distribution"
            body={report.error ?? 'This WSL distribution does not expose apt-get and apt-cache.'}
          />
        ) : (
          <>
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <OriginBadge origin="linux" />
              <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                {distro} · {env?.name} {env?.versionId}
              </span>
              {env?.flatpakInstalled && <StatusPill tone="warn">Flatpak detected (not managed yet)</StatusPill>}
            </div>
            {pkg.linuxSourcesError && <ErrorNotice message={pkg.linuxSourcesError} />}
            {pkg.linuxSourcesLoading && (
              <IndeterminateBar label="Reading /etc/apt/sources.list and sources.list.d inside Ubuntu…" />
            )}
            {!pkg.linuxSourcesLoading && !pkg.linuxSourcesLoaded && !pkg.linuxSourcesError && (
              <EmptyState
                icon="source"
                title="APT repository list has not been loaded"
                body="Choose Load APT sources to read the repository configuration from Ubuntu."
              />
            )}
            {pkg.linuxSourcesLoaded && !pkg.linuxSourcesError && groupedSources.length === 0 && (
              <EmptyState
                icon="source"
                title="No APT repository entries were reported"
                body="The inspected files were missing or contained no active repository lines. Package indexes may still come from images configured elsewhere."
              />
            )}
            {groupedSources.length > 0 && (
              <div className="flex flex-col gap-gutter-xs">
                {groupedSources.map(([file, lines]) => (
                  <div
                    key={file}
                    className="rounded bg-dark-surface-container-low border border-dark-outline-variant/40 overflow-hidden"
                  >
                    <div className="px-gutter-sm py-1 bg-dark-surface-container-high/60 font-mono text-mono-xs text-dark-on-surface-variant break-all border-b border-dark-outline-variant/30">
                      {file}
                    </div>
                    <ul className="p-gutter-sm flex flex-col gap-1">
                      {lines.map((line, index) => (
                        <li
                          key={`${index}-${line.slice(0, 24)}`}
                          className="font-mono text-mono-xs text-dark-on-surface break-words whitespace-pre-wrap"
                        >
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
            <Notice tone="warning">
              Ubuntu repositories are shown read-only. WryxPKG does not add PPAs, rewrite repository files or
              install Flatpak remotes in stage 1. APT upgrades are applied one package at a time and never as an
              automatic whole-distribution upgrade.
            </Notice>
          </>
        )}
      </Panel>
    </div>
  );
};

export const SettingsView: React.FC<{ pkg: WryxPkgController }> = ({ pkg }) => {
  const report = pkg.linuxReport;
  const env = report?.environment;
  const distro = report?.distro ?? null;
  const aptReady = Boolean(distro && env?.aptAvailable);
  const storage = pkg.linuxStorage;
  const [sudoCheck, setSudoCheck] = useState<{
    loading: boolean;
    message?: string;
    tone?: 'ok' | 'warn' | 'bad';
  }>({ loading: false });

  const distroOptions = report?.distros ?? [];
  const savedDefault = pkg.linuxSettings.defaultDistro;
  const savedMissing = Boolean(savedDefault && !distroOptions.some((item) => item.name === savedDefault));

  const diskPercent =
    storage && storage.diskTotalBytes > 0
      ? Math.min(100, Math.max(0, (storage.diskUsedBytes / storage.diskTotalBytes) * 100))
      : null;

  const runSudoCheck = async () => {
    if (!distro) return;
    setSudoCheck({ loading: true });
    try {
      const result = await checkLinuxSudo(distro);
      if (!result.ok) {
        setSudoCheck({ loading: false, tone: 'bad', message: result.error ?? 'Unable to check sudo authorization' });
      } else if (result.authRequired) {
        setSudoCheck({
          loading: false,
          tone: 'warn',
          message: 'Ubuntu requires an administrator password for apt-get. WryxPKG will ask for it interactively when needed.',
        });
      } else {
        setSudoCheck({
          loading: false,
          tone: 'ok',
          message: 'sudo -n works in this Ubuntu distribution; apt-get changes will not need a password prompt.',
        });
      }
    } catch (error) {
      setSudoCheck({
        loading: false,
        tone: 'bad',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  return (
    <div className="flex flex-col gap-gutter-sm pb-gutter-sm">
      <Panel
        title="WryxPKG Preferences"
        subtitle="Settings are stored locally for this account. No polling runs in the background."
      >
        <div className="flex flex-col gap-gutter-xs">
          <ToggleRow
            label="Check WryxOS application updates when WryxPKG opens"
            description="Compares installed WryxOS packages in WryxFS with the active catalog once on open. It never installs updates automatically."
            checked={pkg.settings.checkWryxosUpdatesOnOpen}
            onChange={(next) => pkg.updateSettings({ checkWryxosUpdatesOnOpen: next })}
          />
          <ToggleRow
            label="Confirm Ubuntu package changes before running apt-get"
            description="Install, upgrade, remove and APT maintenance actions ask for confirmation first. Turning this off still requires administrator authorization inside Ubuntu."
            checked={pkg.settings.confirmLinuxChanges}
            onChange={(next) => pkg.updateSettings({ confirmLinuxChanges: next })}
          />
          <ToggleRow
            label="Check Ubuntu updates on open"
            description="When an Ubuntu environment has already been detected, checks for upgradeable APT packages when the Updates tab opens."
            checked={pkg.linuxSettings.checkUpdatesOnOpen}
            onChange={(next) => pkg.updateLinuxSettings({ checkUpdatesOnOpen: next })}
          />
        </div>
        <Notice>
          WryxOS application updates and Ubuntu APT upgrades are independent. Nothing here upgrades an entire
          Linux distribution automatically.
        </Notice>
      </Panel>

      <Panel
        title="Administrator Authorization"
        subtitle="One-time sudo password is forwarded to Ubuntu's sudo via stdin for this operation only. Never stored."
      >
        <div className="flex flex-col gap-gutter-xs">
          <PkgButton
            small
            onClick={() => void runSudoCheck()}
            disabled={sudoCheck.loading || !aptReady}
          >
            {sudoCheck.loading ? 'Checking sudo…' : 'Check administrator authorization'}
          </PkgButton>
          {sudoCheck.message && (
            <Notice tone={sudoCheck.tone === 'bad' ? 'warning' : sudoCheck.tone === 'ok' ? 'info' : 'warning'}>
              <span className={sudoCheck.tone === 'ok' ? 'text-success' : sudoCheck.tone === 'warn' ? 'text-warning' : 'text-danger'}>
                {sudoCheck.message}
              </span>
            </Notice>
          )}
        </div>
      </Panel>

      <Panel
        title="Default Linux Distribution"
        subtitle="Used when WryxPKG selects Ubuntu for APT operations. WSL is still only started when you explicitly check or run Linux operations."
      >
        <div className="flex flex-col gap-gutter-xs">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-dark-on-surface-variant">Default WSL distribution</span>
            <select
              value={savedDefault ?? ''}
              onChange={(event) => pkg.updateLinuxSettings({ defaultDistro: event.target.value || null })}
              className="px-2 py-1.5 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none max-w-md"
            >
              <option value="">Automatic (prefer an Ubuntu distribution)</option>
              {distroOptions.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name} ({item.state}
                  {item.isDefault ? ', WSL default' : ''})
                </option>
              ))}
              {savedMissing && savedDefault && (
                <option value={savedDefault}>{savedDefault} (not currently detected)</option>
              )}
            </select>
          </label>
          <span className="font-body text-body-xs text-dark-on-surface-variant">
            {distroOptions.length === 0
              ? 'No WSL distributions have been discovered yet. Use “Check Ubuntu integration” in the Linux Applications tab.'
              : 'The selection is used the next time WryxPKG checks Ubuntu integration. WryxPKG manages APT packages in the chosen Ubuntu distribution only.'}
          </span>
          {distro && (
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <span className="font-mono text-mono-xs text-dark-on-surface-variant">Currently inspected: {distro}</span>
              <PkgButton small onClick={() => void runSudoCheck()} disabled={sudoCheck.loading || !aptReady}>
                {sudoCheck.loading ? 'Checking sudo…' : 'Check administrator authorization'}
              </PkgButton>
            </div>
          )}
          {sudoCheck.message && (
            <Notice tone={sudoCheck.tone === 'bad' ? 'warning' : 'info'}>
              <span className={sudoCheck.tone === 'ok' ? 'text-success' : sudoCheck.tone === 'warn' ? 'text-warning' : 'text-danger'}>
                {sudoCheck.message}
              </span>
            </Notice>
          )}
        </div>
      </Panel>

      <Panel
        title="Installation Permissions"
        subtitle="WryxOS apps use runtime permissions enforced by the host runtime. Changes take effect the next time the app launches."
      >
        {pkg.installedPackages.length === 0 ? (
          <EmptyState
            icon="lock_open"
            title="No WryxOS applications are installed"
            body="Permissions appear here after you install an application from the WryxOS catalog."
          />
        ) : (
          <div className="flex flex-col gap-gutter-xs">
            {pkg.installedPackages.map((installed) => {
              const appId = installed.manifest.id;
              const declared = installed.manifest.permissions;
              const anyRevoked = declared.some((permission) => !pkg.isPermissionGranted(appId, permission));
              return (
                <div
                  key={appId}
                  className="rounded bg-dark-surface-container-low border border-dark-outline-variant/40 p-gutter-sm flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-gutter-xs flex-wrap">
                        <span className="font-title text-title-xs text-dark-on-surface truncate">
                          {installed.manifest.name}
                        </span>
                        <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                          v{installed.manifest.version}
                        </span>
                        <OriginBadge origin="wryxos" />
                      </div>
                      <div className="font-mono text-mono-xs text-dark-on-surface-variant/80 break-all">{appId}</div>
                    </div>
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      {anyRevoked && (
                        <PkgButton small onClick={() => pkg.resetAppPermissions(appId)}>
                          Grant all declared
                        </PkgButton>
                      )}
                      <PkgButton
                        small
                        variant="ghost"
                        onClick={() =>
                          pkg.openWryxosDetail(
                            appId,
                            pkg.catalog.find((entry) => entry.name === appId),
                          )
                        }
                      >
                        Details
                      </PkgButton>
                    </div>
                  </div>
                  {declared.length === 0 ? (
                    <span className="font-body text-body-xs text-dark-on-surface-variant">
                      No runtime permissions declared.
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-gutter-xs">
                      {declared.map((permission) => {
                        const granted = pkg.isPermissionGranted(appId, permission);
                        return (
                          <button
                            key={permission}
                            type="button"
                            role="switch"
                            aria-checked={granted}
                            aria-label={`${granted ? 'Revoke' : 'Grant'} ${permission} for ${installed.manifest.name}`}
                            onClick={() => pkg.togglePermission(appId, permission, !granted)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-mono-xs transition-colors ${
                              granted
                                ? 'bg-success/15 text-success border-success/40'
                                : 'bg-dark-surface-container-high text-dark-on-surface-variant border-dark-outline-variant/50 line-through'
                            }`}
                          >
                            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                              {granted ? 'check_circle' : 'block'}
                            </span>
                            {permission}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <Notice>
          Ubuntu packages do not use WryxOS runtime permissions; they run under Ubuntu's own dpkg/APT permission
          model. WryxPKG never changes Linux file permissions or sudoers configuration.
        </Notice>
      </Panel>

      <Panel
        title="Storage"
        subtitle="WryxOS package usage in WryxFS and real disk usage reported by Ubuntu inside WSL."
        actions={
          <>
            <PkgButton small variant="ghost" onClick={() => pkg.clearRegistryCacheAndRefresh()}>
              Clear catalog cache
            </PkgButton>
            {aptReady && (
              <PkgButton small onClick={() => pkg.refreshLinuxStorage()} disabled={pkg.linuxStorageLoading}>
                {pkg.linuxStorageLoading ? 'Reading…' : 'Refresh Linux storage'}
              </PkgButton>
            )}
          </>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-xs">
          <div className="rounded bg-dark-surface-container-low border border-dark-outline-variant/40 p-gutter-sm flex flex-col gap-1">
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <OriginBadge origin="wryxos" />
              <span className="font-title text-title-xs text-dark-on-surface">WryxFS package storage</span>
            </div>
            <div className="font-mono text-mono-sm text-dark-on-surface">
              {pkg.wryxosStorage.packages} installed · {pkg.wryxosStorage.files} files ·{' '}
              {formatPkgBytes(pkg.wryxosStorage.bytes)} declared
            </div>
            <span className="font-body text-body-xs text-dark-on-surface-variant">
              WryxOS package sizes come from the installed manifest quotas. Uninstalling is the only way WryxPKG
              removes installed package files.
            </span>
          </div>
          <div className="rounded bg-dark-surface-container-low border border-dark-outline-variant/40 p-gutter-sm flex flex-col gap-1">
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <OriginBadge origin="linux" />
              <span className="font-title text-title-xs text-dark-on-surface">Ubuntu storage</span>
            </div>
            {!aptReady ? (
              <span className="font-body text-body-xs text-dark-on-surface-variant">
                Check Ubuntu integration in the Linux Applications tab to read Linux disk usage.
              </span>
            ) : (
              <>
                {pkg.linuxStorageError && <ErrorNotice message={pkg.linuxStorageError} />}
                {pkg.linuxStorageLoading && <IndeterminateBar label="Reading df and APT cache size inside Ubuntu…" />}
                {storage ? (
                  <>
                    <div className="font-mono text-mono-sm text-dark-on-surface">
                      Used {formatPkgBytes(storage.diskUsedBytes)} of {formatPkgBytes(storage.diskTotalBytes)} ·{' '}
                      {formatPkgBytes(storage.diskAvailableBytes)} free
                    </div>
                    {diskPercent !== null && (
                      <div className="h-1.5 w-full rounded-full bg-dark-surface-container-high overflow-hidden">
                        <div
                          className="h-full rounded-full bg-dark-secondary"
                          style={{ width: `${diskPercent.toFixed(1)}%` }}
                        />
                      </div>
                    )}
                    <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                      APT download cache: {formatPkgBytes(storage.aptCacheBytes)}
                    </span>
                  </>
                ) : (
                  !pkg.linuxStorageLoading && (
                    <span className="font-body text-body-xs text-dark-on-surface-variant">
                      Linux storage has not been loaded yet. Choose Refresh Linux storage.
                    </span>
                  )
                )}
              </>
            )}
          </div>
        </div>
        {aptReady && (
          <div className="flex items-center gap-gutter-xs flex-wrap">
            <PkgButton
              small
              variant="danger"
              onClick={() =>
                pkg.beginLinuxAction({
                  action: 'clean_cache',
                  distro: distro as string,
                  name: 'APT download cache',
                })
              }
            >
              Clean APT download cache
            </PkgButton>
            <span className="font-body text-body-xs text-dark-on-surface-variant">
              Runs <span className="font-mono">apt-get clean</span>, which removes cached .deb downloads only.
              Installed packages are untouched.
            </span>
          </div>
        )}
        <Notice>
          Clearing the catalog cache only drops cached WryxOS registry metadata for the current session; it never
          deletes installed packages or Ubuntu APT indexes.
        </Notice>
      </Panel>

      <Panel
        title="Installation History & Safety"
        subtitle="Credentials are never stored or logged, and privileged operations are allowlisted."
        actions={
          <>
            <PkgButton small onClick={() => pkg.setActiveTab('history')}>
              Open history ({pkg.history.length})
            </PkgButton>
            <PkgButton
              small
              variant="danger"
              disabled={pkg.history.length === 0}
              onClick={() => pkg.clearHistory()}
            >
              Clear history
            </PkgButton>
          </>
        }
      >
        <div className="flex flex-col gap-gutter-xs font-body text-body-xs text-dark-on-surface-variant">
          <div>
            WryxOS application changes are written to WryxFS, hashed with SHA-256, re-read for verification and
            registered with the WryxOS application manager before an operation reports Completed.
          </div>
          <div>
            Ubuntu operations run allowlisted apt-get / apt-cache / dpkg-query commands as argument arrays through
            WryxBridge over loopback inside WSL2. The browser never builds a shell command line from user input.
          </div>
          <div>
            When Ubuntu needs administrator rights, WryxPKG asks interactively for a one-time password and sends
            it once to sudo stdin. It is not stored in settings, history, logs or React state after submission.
          </div>
        </div>
      </Panel>
    </div>
  );
};
