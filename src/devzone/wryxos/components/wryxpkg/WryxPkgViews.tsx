//! WryxPKG tab views: Discover, WryxOS catalog, Linux applications, Installed.

import React, { useMemo } from 'react';
import type { PackageRegistryEntry } from '../../system';
import { formatPkgBytes, getRegistryStatus, isValidAptQuery } from '../../system';
import type { LinuxPrivilegedActionSpec, WryxPkgController } from './types';
import {
  activeQueueTaskFor,
  EmptyState,
  ErrorNotice,
  isActiveStage,
  Notice,
  OriginBadge,
  Panel,
  PkgButton,
  StageBadge,
  StatusPill,
} from './PkgUi';

export const DiscoverView: React.FC<{ pkg: WryxPkgController }> = ({ pkg }) => {
  const installedIds = useMemo(
    () => new Set(pkg.installedPackages.map((entry) => entry.manifest.id)),
    [pkg.installedPackages],
  );
  const activeTasks = pkg.queueTasks.filter((task) => isActiveStage(task.stage));
  const registry = getRegistryStatus();
  const preview = pkg.catalog.slice(0, 6);
  const report = pkg.linuxReport;
  const linuxReady = Boolean(report?.environment?.aptAvailable && report.distro);

  const renderCatalogCard = (entry: PackageRegistryEntry) => {
    const metadata = pkg.metadataFor(entry);
    const installed = installedIds.has(entry.name);
    const installedPkg = pkg.installedPackages.find((item) => item.manifest.id === entry.name);
    const active = activeQueueTaskFor(pkg.queueTasks, 'wryxos', entry.name);
    const updateAvailable = pkg.wryxosUpdates.some((update) => update.packageId === entry.name);
    return (
      <div
        key={entry.name}
        className="rounded-md border border-dark-outline-variant/40 bg-dark-surface-container-high/50 p-gutter-sm flex flex-col gap-gutter-xs min-w-0"
      >
        <div className="flex items-start justify-between gap-gutter-xs">
          <div className="flex items-center gap-gutter-xs min-w-0">
            <div className="w-9 h-9 rounded bg-dark-surface-container-high border border-dark-outline-variant/40 flex items-center justify-center text-dark-primary shrink-0">
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                {metadata.icon}
              </span>
            </div>
            <div className="min-w-0">
              <div className="font-title text-title-xs text-dark-on-surface truncate">{metadata.name}</div>
              <div className="font-mono text-mono-xs text-dark-on-surface-variant truncate">
                v{entry.version} · {metadata.category}
              </div>
            </div>
          </div>
          <OriginBadge origin="wryxos" />
        </div>
        <p className="font-body text-body-xs text-dark-on-surface-variant line-clamp-2">{metadata.description}</p>
        {active && <StageBadge stage={active.stage} />}
        <div className="flex items-center gap-gutter-xs mt-auto pt-1 flex-wrap">
          {!installed && (
            <PkgButton
              variant="primary"
              small
              disabled={Boolean(active) || pkg.catalogLoading}
              onClick={() => pkg.installWryxos(entry)}
            >
              Install
            </PkgButton>
          )}
          {installed && updateAvailable && (
            <PkgButton
              variant="primary"
              small
              disabled={Boolean(active)}
              onClick={() => pkg.updateWryxos(entry.name)}
            >
              Update
            </PkgButton>
          )}
          {installed && installedPkg?.enabled && (
            <PkgButton small disabled={Boolean(active)} onClick={() => pkg.launchWryxos(entry.name)}>
              Launch
            </PkgButton>
          )}
          {installed && !updateAvailable && !installedPkg?.enabled && (
            <PkgButton small disabled={Boolean(active)} onClick={() => pkg.enableWryxos(entry.name)}>
              Enable
            </PkgButton>
          )}
          <PkgButton small variant="ghost" onClick={() => pkg.openWryxosDetail(entry.name, entry)}>
            Details
          </PkgButton>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-gutter-sm pb-gutter-sm">
      <div className="rounded-lg border border-dark-primary/30 bg-gradient-to-br from-dark-primary-container/25 via-dark-surface-container to-dark-surface-container p-gutter-md flex flex-col gap-gutter-sm">
        <div className="flex items-start justify-between gap-gutter-md flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-dark-primary" aria-hidden="true">
                deployed_code
              </span>
              <h2 className="font-headline text-headline-sm text-dark-on-surface">WryxPKG</h2>
            </div>
            <p className="font-body text-body-sm text-dark-on-surface-variant mt-1 max-w-xl">
              One application manager for WryxOS applications installed into WryxFS and real Ubuntu
              Linux packages managed with APT inside WSL2.
            </p>
          </div>
          <div className="flex items-center gap-gutter-xs flex-wrap">
            <PkgButton variant="primary" onClick={() => pkg.refreshCatalog(true)} disabled={pkg.catalogLoading}>
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                refresh
              </span>
              {pkg.catalogLoading ? 'Refreshing…' : 'Refresh catalog'}
            </PkgButton>
            <PkgButton onClick={() => pkg.refreshLinuxEnvironment()} disabled={pkg.linuxLoading}>
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                computer
              </span>
              {pkg.linuxLoading ? 'Checking Ubuntu…' : linuxReady ? 'Re-detect Ubuntu' : 'Check Ubuntu integration'}
            </PkgButton>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter-xs">
          <div className="rounded bg-dark-surface-container-low/70 border border-dark-outline-variant/40 px-gutter-sm py-1.5">
            <div className="font-label text-label-sm text-dark-on-surface-variant">WryxOS apps</div>
            <div className="font-mono text-mono-sm text-dark-on-surface">
              {pkg.installedPackages.length} installed · {pkg.catalog.length} in catalog
            </div>
          </div>
          <div className="rounded bg-dark-surface-container-low/70 border border-dark-outline-variant/40 px-gutter-sm py-1.5">
            <div className="font-label text-label-sm text-dark-on-surface-variant">WryxOS updates</div>
            <div className="font-mono text-mono-sm text-dark-on-surface">
              {pkg.wryxosUpdates.length > 0 ? `${pkg.wryxosUpdates.length} available` : 'None available'}
            </div>
          </div>
          <div className="rounded bg-dark-surface-container-low/70 border border-dark-outline-variant/40 px-gutter-sm py-1.5">
            <div className="font-label text-label-sm text-dark-on-surface-variant">Ubuntu Linux</div>
            <div className="font-mono text-mono-sm text-dark-on-surface truncate">
              {report?.environment
                ? `${report.environment.name} (${report.environment.versionId})`
                : report?.error
                  ? 'Unavailable'
                  : 'Not checked yet'}
            </div>
          </div>
          <div className="rounded bg-dark-surface-container-low/70 border border-dark-outline-variant/40 px-gutter-sm py-1.5">
            <div className="font-label text-label-sm text-dark-on-surface-variant">Installation queue</div>
            <div className="font-mono text-mono-sm text-dark-on-surface">
              {activeTasks.length > 0 ? `${activeTasks.length} active` : 'Idle'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-gutter-xs flex-wrap font-label text-label-sm">
          <StatusPill tone={registry.source === 'remote' ? 'ok' : 'muted'}>
            Catalog: {registry.source === 'remote' ? 'remote registry' : 'bundled catalog'}
          </StatusPill>
          {registry.lastError && <StatusPill tone="warn">Remote registry failed · using bundled</StatusPill>}
          <StatusPill tone={pkg.companionStatus.connected ? (pkg.companionStatus.paired ? 'ok' : 'warn') : 'muted'}>
            WryxBridge: {pkg.companionStatus.connected ? (pkg.companionStatus.paired ? 'connected & paired' : 'not paired') : 'not connected'}
          </StatusPill>
          {linuxReady && (
            <StatusPill tone={report?.environment?.wslgAvailable ? 'ok' : 'muted'}>
              WSLg: {report?.environment?.wslgAvailable ? 'available' : 'not available'}
            </StatusPill>
          )}
        </div>
      </div>

      {pkg.catalogError && <ErrorNotice message={pkg.catalogError} />}

      <Panel
        title="WryxOS Applications"
        subtitle="Bundled and registry packages install into WryxFS, are verified with SHA-256 and run through the WryxOS React runtime."
        actions={
          <PkgButton small variant="ghost" onClick={() => pkg.setActiveTab('wryxos')}>
            Browse all
          </PkgButton>
        }
      >
        {pkg.catalogLoading && pkg.catalog.length === 0 ? (
          <EmptyState icon="hourglass_top" title="Loading WryxPKG catalog…" />
        ) : preview.length === 0 ? (
          <EmptyState icon="inventory_2" title="No WryxOS packages in the active catalog" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">{preview.map(renderCatalogCard)}</div>
        )}
      </Panel>

      <Panel
        title="Linux / Ubuntu Applications"
        subtitle="APT operations run inside WSL2 through the allowlisted WryxBridge protocol. No shell commands are built in the browser."
        actions={
          <PkgButton small variant="ghost" onClick={() => pkg.setActiveTab('linux')}>
            Open Linux applications
          </PkgButton>
        }
      >
        {report?.error && !report.environment ? (
          <ErrorNotice message={report.error} />
        ) : !report?.environment ? (
          <EmptyState
            icon="computer"
            title="Ubuntu integration has not been checked yet"
            body="WryxPKG starts checking WSL only when you ask, so a stopped Ubuntu distribution is not started in the background."
          />
        ) : (
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <OriginBadge origin="linux" />
              <span className="font-title text-title-xs text-dark-on-surface">{report.environment.name}</span>
              <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                {report.distro} · kernel {report.environment.kernel}
              </span>
              {report.environment.aptVersion && (
                <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                  {report.environment.aptVersion}
                </span>
              )}
            </div>
            <div className="font-body text-body-xs text-dark-on-surface-variant">
              {report.environment.aptAvailable
                ? `${pkg.linuxInstalled.length} APT packages discovered${pkg.linuxInstalledLoading ? ' (refreshing…)' : ''}. Flatpak: ${
                    report.environment.flatpakInstalled ? 'detected (not managed by WryxPKG yet)' : 'not installed'
                  }.`
                : 'APT is not available in this distribution. WryxPKG will not simulate package operations.'}
            </div>
            {pkg.linuxInstalledError && <ErrorNotice message={pkg.linuxInstalledError} />}
            {linuxReady && (
              <div className="flex items-center gap-gutter-xs flex-wrap">
                <PkgButton small onClick={() => pkg.refreshLinuxInstalled()} disabled={pkg.linuxInstalledLoading}>
                  Refresh installed packages
                </PkgButton>
                <PkgButton
                  small
                  onClick={() =>
                    pkg.beginLinuxAction({
                      action: 'update_index',
                      distro: report.distro as string,
                      name: 'APT package index',
                    })
                  }
                >
                  Update APT index
                </PkgButton>
                <PkgButton small variant="ghost" onClick={() => pkg.setActiveTab('updates')}>
                  View updates
                </PkgButton>
              </div>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
};

export const WryxosCatalogView: React.FC<{ pkg: WryxPkgController }> = ({ pkg }) => {
  const metadataList = useMemo(
    () => pkg.catalog.map((entry) => ({ entry, metadata: pkg.metadataFor(entry) })),
    [pkg.catalog, pkg.metadataFor],
  );
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of metadataList) set.add(item.metadata.category || 'Other');
    return ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [metadataList]);

  const query = pkg.wryxosQuery.trim().toLowerCase();
  const filtered = metadataList.filter(({ entry, metadata }) => {
    if (pkg.wryxosCategory !== 'All' && metadata.category !== pkg.wryxosCategory) return false;
    if (!query) return true;
    return (
      entry.name.toLowerCase().includes(query) ||
      metadata.name.toLowerCase().includes(query) ||
      metadata.description.toLowerCase().includes(query) ||
      metadata.publisher.toLowerCase().includes(query)
    );
  });
  const installedIds = new Set(pkg.installedPackages.map((item) => item.manifest.id));
  const updateIds = new Set(pkg.wryxosUpdates.map((item) => item.packageId));
  const registry = getRegistryStatus();

  return (
    <div className="flex flex-col gap-gutter-sm pb-gutter-sm">
      <Panel
        title="WryxOS Applications"
        subtitle={`Active catalog: ${registry.source === 'remote' ? `remote registry (${registry.url ?? 'configured'})` : 'bundled catalog'}${
          registry.lastError ? ` · remote failed (${registry.lastError})` : ''
        }`}
        actions={
          <PkgButton small onClick={() => pkg.refreshCatalog(true)} disabled={pkg.catalogLoading}>
            {pkg.catalogLoading ? 'Refreshing…' : 'Refresh catalog'}
          </PkgButton>
        }
      >
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex gap-gutter-xs items-center">
            <span className="material-symbols-outlined text-body-md text-dark-on-surface-variant" aria-hidden="true">
              search
            </span>
            <input
              type="text"
              value={pkg.wryxosQuery}
              onChange={(event) => pkg.setWryxosQuery(event.target.value)}
              placeholder="Search WryxOS applications by name, publisher or description…"
              aria-label="Search WryxOS applications"
              className="flex-1 min-w-0 px-2 py-1.5 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-body text-body-sm text-dark-on-surface outline-none focus:border-dark-primary"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => pkg.setWryxosCategory(category)}
                className={`px-2 py-0.5 rounded-full border font-label text-label-sm transition-colors ${
                  pkg.wryxosCategory === category
                    ? 'bg-dark-primary-container text-dark-on-primary-container border-dark-primary/60'
                    : 'bg-dark-surface-container-high text-dark-on-surface-variant border-dark-outline-variant/40 hover:text-dark-on-surface'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>
        {pkg.catalogError && <ErrorNotice message={pkg.catalogError} onDismiss={() => pkg.refreshCatalog(false)} />}
      </Panel>

      {pkg.catalogLoading && pkg.catalog.length === 0 ? (
        <Panel>
          <EmptyState icon="hourglass_top" title="Loading WryxPKG catalog…" />
        </Panel>
      ) : filtered.length === 0 ? (
        <Panel>
          <EmptyState
            icon="search_off"
            title={pkg.catalog.length === 0 ? 'No packages in the active catalog' : 'No WryxOS packages match your filters'}
          />
        </Panel>
      ) : (
        <div className="flex flex-col gap-gutter-xs">
          {filtered.map(({ entry, metadata }) => {
            const installed = installedIds.has(entry.name);
            const installedPkg = pkg.installedPackages.find((item) => item.manifest.id === entry.name);
            const updateAvailable = updateIds.has(entry.name);
            const active = activeQueueTaskFor(pkg.queueTasks, 'wryxos', entry.name);
            return (
              <div
                key={`${entry.name}@${entry.version}`}
                className="rounded-md bg-dark-surface-container border border-dark-outline-variant/40 p-gutter-sm flex flex-col gap-gutter-xs"
              >
                <div className="flex items-start gap-gutter-sm min-w-0">
                  <div className="w-11 h-11 rounded-md bg-dark-surface-container-high border border-dark-outline-variant/40 flex items-center justify-center text-dark-primary shrink-0">
                    <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                      {metadata.icon}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      <span className="font-title text-title-sm text-dark-on-surface truncate">{metadata.name}</span>
                      <span className="font-mono text-mono-xs text-dark-on-surface-variant">v{entry.version}</span>
                      <OriginBadge origin="wryxos" />
                      <StatusPill tone="muted">{metadata.category}</StatusPill>
                      {entry.source === 'bundled' ? (
                        <StatusPill tone="muted">bundled</StatusPill>
                      ) : (
                        <StatusPill tone="ok">remote</StatusPill>
                      )}
                      {installed && <StatusPill tone="ok">Installed</StatusPill>}
                      {installed && updateAvailable && <StatusPill tone="warn">Update available</StatusPill>}
                      {installed && installedPkg && !installedPkg.enabled && (
                        <StatusPill tone="warn">Disabled</StatusPill>
                      )}
                      {active && <StageBadge stage={active.stage} />}
                    </div>
                    <div className="font-body text-body-xs text-dark-on-surface-variant">
                      {metadata.publisher} · {formatPkgBytes(entry.size)} · {entry.files.length} files ·{' '}
                      {entry.dependencies.length > 0
                        ? `depends on ${entry.dependencies.join(', ')}`
                        : 'no package dependencies'}
                    </div>
                    <p className="font-body text-body-xs text-dark-on-surface-variant line-clamp-2">
                      {metadata.description}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-gutter-xs flex-wrap">
                  {!installed && (
                    <PkgButton
                      variant="primary"
                      small
                      disabled={Boolean(active)}
                      onClick={() => pkg.installWryxos(entry)}
                    >
                      Install
                    </PkgButton>
                  )}
                  {installed && updateAvailable && (
                    <PkgButton
                      variant="primary"
                      small
                      disabled={Boolean(active)}
                      onClick={() => pkg.updateWryxos(entry.name)}
                    >
                      Update to {pkg.wryxosUpdates.find((item) => item.packageId === entry.name)?.latestVersion ?? entry.version}
                    </PkgButton>
                  )}
                  {installed && installedPkg?.enabled && (
                    <PkgButton small disabled={Boolean(active)} onClick={() => pkg.launchWryxos(entry.name)}>
                      Launch
                    </PkgButton>
                  )}
                  {installed && installedPkg && !installedPkg.enabled && (
                    <PkgButton small disabled={Boolean(active)} onClick={() => pkg.enableWryxos(entry.name)}>
                      Enable
                    </PkgButton>
                  )}
                  {installed && (
                    <PkgButton
                      small
                      variant="danger"
                      disabled={Boolean(active)}
                      onClick={() => pkg.uninstallWryxos(entry.name)}
                    >
                      Uninstall
                    </PkgButton>
                  )}
                  <PkgButton small variant="ghost" onClick={() => pkg.openWryxosDetail(entry.name, entry)}>
                    Details
                  </PkgButton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const LinuxView: React.FC<{ pkg: WryxPkgController }> = ({ pkg }) => {
  const report = pkg.linuxReport;
  const env = report?.environment;
  const distro = report?.distro ?? null;
  const aptReady = Boolean(distro && env?.aptAvailable);
  const installedNames = useMemo(
    () => new Set(pkg.linuxInstalled.map((entry) => entry.name)),
    [pkg.linuxInstalled],
  );
  const queryError =
    pkg.linuxSearchQuery.trim().length > 0 && !isValidAptQuery(pkg.linuxSearchQuery)
      ? 'Use letters, numbers, spaces and . _ + - only (max 64 characters, starting with a letter or number).'
      : null;
  const filter = pkg.linuxInstalledQuery.trim().toLowerCase();
  const filteredInstalled = filter
    ? pkg.linuxInstalled.filter(
        (entry) =>
          entry.name.toLowerCase().includes(filter) ||
          entry.summary.toLowerCase().includes(filter) ||
          entry.version.toLowerCase().includes(filter),
      )
    : pkg.linuxInstalled;
  const visibleInstalled = filteredInstalled.slice(0, pkg.linuxInstalledLimit);

  const runIndexAction = (spec: LinuxPrivilegedActionSpec) => pkg.beginLinuxAction(spec);

  return (
    <div className="flex flex-col gap-gutter-sm pb-gutter-sm">
      <Panel
        title="Ubuntu Linux Environment"
        subtitle="WryxPKG talks to Ubuntu through WryxBridge on the loopback companion and WSL2. Nothing is emulated in the browser."
        actions={
          <PkgButton small onClick={() => pkg.refreshLinuxEnvironment()} disabled={pkg.linuxLoading}>
            {pkg.linuxLoading ? 'Checking…' : report ? 'Refresh' : 'Check Ubuntu integration'}
          </PkgButton>
        }
      >
        {pkg.linuxLoading && !report ? (
          <EmptyState icon="hourglass_top" title="Checking WSL and Ubuntu through WryxBridge…" />
        ) : !report ? (
          <EmptyState
            icon="computer"
            title="Ubuntu integration has not been checked yet"
            body="WryxPKG does not start WSL automatically. Choose “Check Ubuntu integration” to discover distributions and inspect APT."
          />
        ) : report.error && !env ? (
          <div className="flex flex-col gap-gutter-xs">
            <ErrorNotice message={report.error} />
            <Notice tone="warning">
              {pkg.companionStatus.connected
                ? 'Start WSL or install Ubuntu through WSL, then retry. WryxBridge pairing can be done in Settings → System.'
                : 'WryxBridge is not connected. Start the Windows companion (pnpm start in companion/windows) and retry.'}
            </Notice>
          </div>
        ) : env ? (
          <div className="flex flex-col gap-gutter-sm">
            {report.error && <ErrorNotice message={report.error} />}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-xs">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-dark-on-surface-variant">WSL distribution</span>
                <select
                  value={distro ?? ''}
                  onChange={(event) => pkg.refreshLinuxEnvironment(event.target.value || undefined)}
                  disabled={pkg.linuxLoading}
                  className="px-2 py-1.5 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none"
                >
                  {report.distros.map((item) => (
                    <option key={item.name} value={item.name}>
                      {item.name} ({item.state}
                      {item.isDefault ? ', default' : ''})
                    </option>
                  ))}
                </select>
              </label>
              <div className="rounded bg-dark-surface-container-low border border-dark-outline-variant/40 px-gutter-sm py-1.5 flex flex-col gap-0.5">
                <span className="font-label text-label-sm text-dark-on-surface-variant">Detected system</span>
                <span className="font-mono text-mono-xs text-dark-on-surface break-words">
                  {env.name} · id {env.id} · version {env.versionId}
                </span>
                <span className="font-mono text-mono-xs text-dark-on-surface-variant break-words">
                  kernel {env.kernel} · {env.aptVersion ?? (env.aptAvailable ? 'apt available' : 'APT not available')}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <StatusPill tone={env.aptAvailable ? 'ok' : 'bad'}>APT: {env.aptAvailable ? 'available' : 'unavailable'}</StatusPill>
              <StatusPill tone={env.dpkgAvailable ? 'ok' : 'bad'}>dpkg: {env.dpkgAvailable ? 'available' : 'unavailable'}</StatusPill>
              <StatusPill tone={env.wslgAvailable ? 'ok' : 'muted'}>WSLg: {env.wslgAvailable ? 'available' : 'not available'}</StatusPill>
              <StatusPill tone={env.flatpakInstalled ? 'warn' : 'muted'}>
                Flatpak: {env.flatpakInstalled ? 'detected (not managed yet)' : 'not installed'}
              </StatusPill>
              {env.display && <StatusPill tone="muted">DISPLAY {env.display}</StatusPill>}
              {env.waylandDisplay && <StatusPill tone="muted">WAYLAND {env.waylandDisplay}</StatusPill>}
            </div>
            {!env.aptAvailable && (
              <Notice tone="warning">
                APT (apt-get / apt-cache) was not found in {distro}. WryxPKG only manages APT packages in stage 1.
              </Notice>
            )}
            {aptReady && (
              <div className="flex items-center gap-gutter-xs flex-wrap">
                <PkgButton
                  small
                  onClick={() => runIndexAction({ action: 'update_index', distro: distro as string, name: 'APT package index' })}
                >
                  Update APT index
                </PkgButton>
                <PkgButton
                  small
                  onClick={() => runIndexAction({ action: 'clean_cache', distro: distro as string, name: 'APT download cache' })}
                >
                  Clean APT cache
                </PkgButton>
                <PkgButton small variant="ghost" onClick={() => pkg.setActiveTab('sources')}>
                  Package sources
                </PkgButton>
              </div>
            )}
          </div>
        ) : null}
      </Panel>

      {aptReady && (
        <>
          <Panel
            title="Search Ubuntu Packages"
            subtitle={`Search the APT cache in ${distro}. Installs only happen after apt-get and dpkg confirm success.`}
          >
            <form
              className="flex gap-gutter-xs items-center flex-wrap"
              onSubmit={(event) => {
                event.preventDefault();
                pkg.searchLinux();
              }}
            >
              <input
                type="text"
                value={pkg.linuxSearchQuery}
                onChange={(event) => pkg.setLinuxSearchQuery(event.target.value)}
                placeholder="e.g. htop, firefox, build-essential"
                aria-label="Search Ubuntu packages"
                className="flex-1 min-w-[200px] px-2 py-1.5 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-body text-body-sm text-dark-on-surface outline-none focus:border-dark-primary"
              />
              <PkgButton
                variant="primary"
                type="submit"
                disabled={pkg.linuxSearching || !isValidAptQuery(pkg.linuxSearchQuery) || !pkg.companionStatus.connected}
              >
                {pkg.linuxSearching ? 'Searching…' : 'Search'}
              </PkgButton>
            </form>
            {queryError && <Notice tone="warning">{queryError}</Notice>}
            {pkg.linuxSearchError && <ErrorNotice message={pkg.linuxSearchError} />}
            {pkg.linuxSearching && <EmptyState icon="hourglass_top" title="Searching APT package cache…" />}
            {!pkg.linuxSearching && pkg.linuxSearchResults.length > 0 && (
              <div className="flex flex-col divide-y divide-dark-outline-variant/30 border border-dark-outline-variant/40 rounded overflow-hidden">
                {pkg.linuxSearchResults.map((item) => {
                  const installed = installedNames.has(item.name);
                  const active = activeQueueTaskFor(pkg.queueTasks, 'linux', item.name);
                  return (
                    <div key={item.name} className="flex items-center gap-gutter-sm px-gutter-sm py-1.5 bg-dark-surface-container-low/50">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-gutter-xs flex-wrap">
                          <span className="font-mono text-mono-sm text-dark-on-surface">{item.name}</span>
                          <OriginBadge origin="linux" />
                          {installed && <StatusPill tone="ok">Installed</StatusPill>}
                          {active && <StageBadge stage={active.stage} />}
                        </div>
                        <div className="font-body text-body-xs text-dark-on-surface-variant line-clamp-2">{item.description}</div>
                      </div>
                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <PkgButton small variant="ghost" onClick={() => pkg.openLinuxDetail(item.name, { description: item.description })}>
                          Details
                        </PkgButton>
                        {!installed && (
                          <PkgButton
                            small
                            variant="primary"
                            disabled={Boolean(active)}
                            onClick={() =>
                              pkg.beginLinuxAction({
                                action: 'install',
                                distro: distro as string,
                                packageName: item.name,
                                name: item.name,
                              })
                            }
                          >
                            Install
                          </PkgButton>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {!pkg.linuxSearching && !pkg.linuxSearchError && pkg.linuxSearchResults.length === 0 && pkg.linuxSearchQuery.trim().length > 0 && (
              <EmptyState icon="search_off" title="No packages returned yet" body="Run a search to query apt-cache in Ubuntu." />
            )}
          </Panel>

          <Panel
            title={`Installed Ubuntu Packages (${pkg.linuxInstalled.length})`}
            subtitle={`Discovered with dpkg-query in ${distro}. Install dates are not recorded by dpkg.`}
            actions={
              <PkgButton small onClick={() => pkg.refreshLinuxInstalled()} disabled={pkg.linuxInstalledLoading}>
                {pkg.linuxInstalledLoading ? 'Refreshing…' : 'Refresh'}
              </PkgButton>
            }
          >
            <input
              type="text"
              value={pkg.linuxInstalledQuery}
              onChange={(event) => pkg.setLinuxInstalledQuery(event.target.value)}
              placeholder="Filter installed Ubuntu packages…"
              aria-label="Filter installed Ubuntu packages"
              className="px-2 py-1.5 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-body text-body-sm text-dark-on-surface outline-none focus:border-dark-primary"
            />
            {pkg.linuxInstalledError && <ErrorNotice message={pkg.linuxInstalledError} />}
            {pkg.linuxInstalledLoading && pkg.linuxInstalled.length === 0 ? (
              <EmptyState icon="hourglass_top" title="Reading installed packages with dpkg-query…" />
            ) : filteredInstalled.length === 0 ? (
              <EmptyState
                icon="inventory_2"
                title={pkg.linuxInstalled.length === 0 ? 'No installed Ubuntu packages were discovered' : 'No installed packages match the filter'}
              />
            ) : (
              <>
                <div className="flex flex-col divide-y divide-dark-outline-variant/25 border border-dark-outline-variant/40 rounded overflow-hidden">
                  {visibleInstalled.map((item) => {
                    const active = activeQueueTaskFor(pkg.queueTasks, 'linux', item.name);
                    return (
                      <div key={`${item.distro}:${item.name}`} className="flex items-center gap-gutter-sm px-gutter-sm py-1.5 bg-dark-surface-container-low/40">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-gutter-xs flex-wrap">
                            <span className="font-mono text-mono-sm text-dark-on-surface">{item.name}</span>
                            <span className="font-mono text-mono-xs text-dark-on-surface-variant">{item.version}</span>
                            <StatusPill tone="muted">{item.architecture}</StatusPill>
                            {active && <StageBadge stage={active.stage} />}
                          </div>
                          {item.summary && (
                            <div className="font-body text-body-xs text-dark-on-surface-variant line-clamp-1">{item.summary}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-gutter-xs shrink-0">
                          <PkgButton
                            small
                            variant="ghost"
                            onClick={() =>
                              pkg.openLinuxDetail(item.name, {
                                distro: item.distro,
                                description: item.summary,
                                installedRecord: {
                                  name: item.name,
                                  version: item.version,
                                  architecture: item.architecture,
                                  summary: item.summary,
                                },
                              })
                            }
                          >
                            Details
                          </PkgButton>
                          <PkgButton small disabled={Boolean(active)} onClick={() => pkg.launchLinux(item.name, item.distro)}>
                            Launch
                          </PkgButton>
                          <PkgButton
                            small
                            variant="danger"
                            disabled={Boolean(active)}
                            onClick={() =>
                              pkg.beginLinuxAction({
                                action: 'remove',
                                distro: item.distro,
                                packageName: item.name,
                                name: item.name,
                                version: item.version,
                              })
                            }
                          >
                            Remove
                          </PkgButton>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                  <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                    Showing {visibleInstalled.length} of {filteredInstalled.length}
                  </span>
                  {visibleInstalled.length < filteredInstalled.length && (
                    <PkgButton small onClick={() => pkg.showMoreLinuxInstalled()}>
                      Show more
                    </PkgButton>
                  )}
                </div>
              </>
            )}
          </Panel>
        </>
      )}
    </div>
  );
};

export const InstalledView: React.FC<{ pkg: WryxPkgController }> = ({ pkg }) => {
  const items = pkg.unifiedInstalled;
  const query = pkg.installedQuery.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (pkg.installedOriginFilter !== 'all' && item.origin !== pkg.installedOriginFilter) return false;
    if (!query) return true;
    return (
      item.name.toLowerCase().includes(query) ||
      item.packageId.toLowerCase().includes(query) ||
      item.description.toLowerCase().includes(query) ||
      item.source.toLowerCase().includes(query)
    );
  });
  const wryxosCount = items.filter((item) => item.origin === 'wryxos').length;
  const linuxCount = items.filter((item) => item.origin === 'linux').length;
  const report = pkg.linuxReport;
  const linuxScanNeeded = !report && !pkg.linuxLoading;
  const updateNameSet = new Set(pkg.wryxosUpdates.map((item) => item.packageId));
  const linuxUpdateSet = new Set(pkg.linuxUpdates.map((item) => item.name));

  return (
    <div className="flex flex-col gap-gutter-sm pb-gutter-sm">
      <Panel
        title="Installed Applications"
        subtitle="One library with explicit origin labels: WryxOS apps live in WryxFS and Linux packages live in Ubuntu via dpkg/APT."
        actions={
          <>
            <PkgButton small onClick={() => pkg.refreshWryxosUpdates()} disabled={pkg.wryxosUpdatesLoading}>
              Refresh WryxOS
            </PkgButton>
            {report?.distro && report.environment?.aptAvailable && (
              <PkgButton small onClick={() => pkg.refreshLinuxInstalled()} disabled={pkg.linuxInstalledLoading}>
                {pkg.linuxInstalledLoading ? 'Scanning Ubuntu…' : 'Scan Ubuntu'}
              </PkgButton>
            )}
          </>
        }
      >
        <div className="flex gap-gutter-xs items-center flex-wrap">
          <input
            type="text"
            value={pkg.installedQuery}
            onChange={(event) => pkg.setInstalledQuery(event.target.value)}
            placeholder="Search installed applications…"
            aria-label="Search installed applications"
            className="flex-1 min-w-[200px] px-2 py-1.5 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-body text-body-sm text-dark-on-surface outline-none focus:border-dark-primary"
          />
          {(
            [
              ['all', `All (${items.length})`],
              ['wryxos', `WryxOS (${wryxosCount})`],
              ['linux', `Linux / Ubuntu (${linuxCount})`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => pkg.setInstalledOriginFilter(value)}
              className={`px-2 py-1 rounded font-label text-label-sm border transition-colors ${
                pkg.installedOriginFilter === value
                  ? 'bg-dark-primary-container text-dark-on-primary-container border-dark-primary/60'
                  : 'bg-dark-surface-container-high text-dark-on-surface-variant border-dark-outline-variant/40 hover:text-dark-on-surface'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {linuxScanNeeded && (
          <Notice>
            <div className="flex items-center gap-gutter-sm flex-wrap">
              <span>Ubuntu packages have not been scanned yet.</span>
              <PkgButton small onClick={() => pkg.refreshLinuxEnvironment()}>
                Scan Linux integration
              </PkgButton>
            </div>
          </Notice>
        )}
        {report?.error && !report.environment && <ErrorNotice message={report.error} />}
        {pkg.linuxInstalledError && <ErrorNotice message={pkg.linuxInstalledError} />}
      </Panel>

      {filtered.length === 0 ? (
        <Panel>
          <EmptyState
            icon="inventory_2"
            title="No installed applications match"
            body="Install a WryxOS package from the catalog or an Ubuntu package from the Linux tab."
          />
        </Panel>
      ) : (
        <div className="flex flex-col gap-gutter-xs">
          {filtered.map((item) => {
            const active = activeQueueTaskFor(pkg.queueTasks, item.origin, item.packageId);
            const installedPkg =
              item.origin === 'wryxos'
                ? pkg.installedPackages.find((entry) => entry.manifest.id === item.packageId)
                : undefined;
            const hasWryxosUpdate = item.origin === 'wryxos' && updateNameSet.has(item.packageId);
            const hasLinuxUpdate = item.origin === 'linux' && linuxUpdateSet.has(item.packageId);
            return (
              <div
                key={item.key}
                className="rounded-md bg-dark-surface-container border border-dark-outline-variant/40 p-gutter-sm flex flex-col gap-gutter-xs"
              >
                <div className="flex items-start gap-gutter-sm min-w-0">
                  <div
                    className={`w-10 h-10 rounded-md border flex items-center justify-center shrink-0 ${
                      item.origin === 'wryxos'
                        ? 'bg-dark-primary-container/25 border-dark-primary/40 text-dark-primary'
                        : 'bg-warning/10 border-warning/35 text-warning'
                    }`}
                  >
                    <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                      {item.icon}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      <span className="font-title text-title-xs text-dark-on-surface truncate">{item.name}</span>
                      <span className="font-mono text-mono-xs text-dark-on-surface-variant">v{item.version}</span>
                      <OriginBadge origin={item.origin} />
                      {item.origin === 'wryxos' && item.enabled === false && <StatusPill tone="warn">Disabled</StatusPill>}
                      {item.origin === 'wryxos' && item.verified === false && <StatusPill tone="bad">Checksum mismatch</StatusPill>}
                      {hasWryxosUpdate && <StatusPill tone="warn">Update available</StatusPill>}
                      {hasLinuxUpdate && <StatusPill tone="warn">Update available</StatusPill>}
                      {active && <StageBadge stage={active.stage} />}
                    </div>
                    <div className="font-mono text-mono-xs text-dark-on-surface-variant truncate">
                      {item.source}
                      {item.packageId !== item.name ? ` · ${item.packageId}` : ''}
                    </div>
                    <div className="font-body text-body-xs text-dark-on-surface-variant line-clamp-2">
                      {item.description || 'No description reported.'}
                    </div>
                    <div className="font-body text-body-xs text-dark-on-surface-variant/80">
                      {item.origin === 'wryxos'
                        ? `Installed ${item.installedAt ? new Date(item.installedAt).toLocaleString() : 'unknown'}`
                        : 'Install date not recorded by dpkg'}
                      {item.architecture ? ` · ${item.architecture}` : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-gutter-xs flex-wrap">
                  {item.origin === 'wryxos' && installedPkg?.enabled && (
                    <PkgButton small variant="primary" disabled={Boolean(active)} onClick={() => pkg.launchWryxos(item.packageId)}>
                      Launch
                    </PkgButton>
                  )}
                  {item.origin === 'wryxos' && installedPkg && !installedPkg.enabled && (
                    <PkgButton small variant="primary" disabled={Boolean(active)} onClick={() => pkg.enableWryxos(item.packageId)}>
                      Enable
                    </PkgButton>
                  )}
                  {item.origin === 'wryxos' && installedPkg?.enabled && (
                    <PkgButton small disabled={Boolean(active)} onClick={() => pkg.disableWryxos(item.packageId)}>
                      Disable
                    </PkgButton>
                  )}
                  {item.origin === 'linux' && (
                    <PkgButton
                      small
                      variant="primary"
                      disabled={Boolean(active)}
                      onClick={() => pkg.launchLinux(item.packageId, item.distro)}
                    >
                      Launch
                    </PkgButton>
                  )}
                  {hasWryxosUpdate && (
                    <PkgButton small disabled={Boolean(active)} onClick={() => pkg.updateWryxos(item.packageId)}>
                      Update
                    </PkgButton>
                  )}
                  {hasLinuxUpdate && item.distro && (
                    <PkgButton
                      small
                      disabled={Boolean(active)}
                      onClick={() =>
                        pkg.beginLinuxAction({
                          action: 'upgrade',
                          distro: item.distro as string,
                          packageName: item.packageId,
                          name: item.name,
                          version: item.version,
                        })
                      }
                    >
                      Upgrade
                    </PkgButton>
                  )}
                  {item.origin === 'wryxos' && (
                    <PkgButton
                      small
                      variant="danger"
                      disabled={Boolean(active)}
                      onClick={() => pkg.uninstallWryxos(item.packageId)}
                    >
                      Uninstall
                    </PkgButton>
                  )}
                  {item.origin === 'linux' && item.distro && (
                    <PkgButton
                      small
                      variant="danger"
                      disabled={Boolean(active)}
                      onClick={() =>
                        pkg.beginLinuxAction({
                          action: 'remove',
                          distro: item.distro as string,
                          packageName: item.packageId,
                          name: item.name,
                          version: item.version,
                        })
                      }
                    >
                      Remove
                    </PkgButton>
                  )}
                  <PkgButton
                    small
                    variant="ghost"
                    onClick={() => {
                      if (item.origin === 'wryxos') {
                        pkg.openWryxosDetail(item.packageId, pkg.catalog.find((entry) => entry.name === item.packageId));
                      } else if (item.distro) {
                        pkg.openLinuxDetail(item.packageId, { distro: item.distro });
                      }
                    }}
                  >
                    Details
                  </PkgButton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
