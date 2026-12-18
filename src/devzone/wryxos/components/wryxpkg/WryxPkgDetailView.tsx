//! WryxPKG application details view for WryxOS packages and Ubuntu packages.

import React, { useState } from 'react';
import { formatPkgBytes } from '../../system';
import type { WryxPkgController } from './types';
import {
  activeQueueTaskFor,
  EmptyState,
  ErrorNotice,
  formatTimestamp,
  IndeterminateBar,
  Notice,
  OriginBadge,
  Panel,
  PkgButton,
  StatusPill,
} from './PkgUi';

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded bg-dark-surface-container-low border border-dark-outline-variant/40 px-gutter-sm py-1.5 min-w-0">
      <div className="font-label text-label-sm text-dark-on-surface-variant">{label}</div>
      <div className="font-body text-body-xs text-dark-on-surface break-words">{children}</div>
    </div>
  );
}

function isSafeHomepage(homepage: string | undefined): homepage is string {
  return typeof homepage === 'string' && /^https?:\/\//i.test(homepage);
}

export const DetailsView: React.FC<{ pkg: WryxPkgController }> = ({ pkg }) => {
  const detail = pkg.detail;
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (!detail) {
    return (
      <Panel>
        <EmptyState
          icon="info"
          title="No application selected"
          body="Choose Details on an application card to inspect it."
        />
      </Panel>
    );
  }

  if (detail.origin === 'wryxos') {
    const metadata = detail.metadata;
    const appId = detail.appId;
    const entry = detail.entry ?? pkg.catalog.find((item) => item.name === appId);
    const installed = pkg.installedPackages.find((item) => item.manifest.id === appId);
    const updateInfo = pkg.wryxosUpdates.find((item) => item.packageId === appId);
    const active = activeQueueTaskFor(pkg.queueTasks, 'wryxos', appId);
    const permissions = installed ? installed.manifest.permissions : metadata.permissions;
    const homepage = metadata.homepage;

    const handleVerify = async () => {
      setVerifyBusy(true);
      setVerifyMessage(null);
      try {
        const result = await pkg.verifyWryxos(appId);
        setVerifyMessage(
          result.verified
            ? { ok: true, text: 'SHA-256 checksum of the installed files matches the recorded checksum.' }
            : { ok: false, text: result.error ?? 'Installed files did not match the recorded checksum.' },
        );
      } finally {
        setVerifyBusy(false);
      }
    };

    return (
      <div className="flex flex-col gap-gutter-sm pb-gutter-sm" data-permission-revision={pkg.permissionRevision}>
        <div className="flex items-center gap-gutter-sm flex-wrap">
          <PkgButton small onClick={pkg.closeDetail}>
            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
              arrow_back
            </span>
            Back
          </PkgButton>
          <div className="w-10 h-10 rounded-md bg-dark-primary-container/25 border border-dark-primary/40 text-dark-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
              {metadata.icon}
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <h2 className="font-title text-title-sm text-dark-on-surface truncate">{metadata.name}</h2>
              <span className="font-mono text-mono-xs text-dark-on-surface-variant">v{metadata.version}</span>
              <OriginBadge origin="wryxos" />
              {installed && <StatusPill tone="ok">Installed</StatusPill>}
              {installed && installed.enabled === false && <StatusPill tone="warn">Disabled</StatusPill>}
              {installed && updateInfo && <StatusPill tone="warn">Update available</StatusPill>}
              {installed && <StatusPill tone={installed.verified ? 'ok' : 'bad'}>{installed.verified ? 'Checksum verified' : 'Checksum mismatch'}</StatusPill>}
              {active && <StatusPill tone="warn">{active.stage}</StatusPill>}
            </div>
            <div className="font-mono text-mono-xs text-dark-on-surface-variant truncate">
              {appId} · {metadata.publisher} · {metadata.category}
            </div>
          </div>
          <div className="ml-auto">
            <PkgButton small onClick={() => pkg.refreshDetail()} disabled={pkg.detailLoading}>
              Refresh
            </PkgButton>
          </div>
        </div>

        {pkg.detailError && <ErrorNotice message={pkg.detailError} />}

        <Panel
          title="Overview"
          subtitle={`${metadata.publisher} · ${metadata.license ?? 'License not declared'}`}
          actions={
            <>
              {!installed && entry && (
                <PkgButton small variant="primary" disabled={Boolean(active)} onClick={() => pkg.installWryxos(entry)}>
                  Install
                </PkgButton>
              )}
              {installed && installed.enabled && (
                <PkgButton small variant="primary" disabled={Boolean(active)} onClick={() => pkg.launchWryxos(appId)}>
                  Launch
                </PkgButton>
              )}
              {installed && installed.enabled === false && (
                <PkgButton small variant="primary" disabled={Boolean(active)} onClick={() => pkg.enableWryxos(appId)}>
                  Enable
                </PkgButton>
              )}
              {installed && installed.enabled && (
                <PkgButton small disabled={Boolean(active)} onClick={() => pkg.disableWryxos(appId)}>
                  Disable
                </PkgButton>
              )}
              {installed && updateInfo && (
                <PkgButton small disabled={Boolean(active)} onClick={() => pkg.updateWryxos(appId)}>
                  Update to {updateInfo.latestVersion}
                </PkgButton>
              )}
              {installed && (
                <PkgButton small disabled={verifyBusy || Boolean(active)} onClick={() => void handleVerify()}>
                  {verifyBusy ? 'Verifying…' : 'Verify checksum'}
                </PkgButton>
              )}
              {installed && (
                <PkgButton small variant="danger" disabled={Boolean(active)} onClick={() => pkg.uninstallWryxos(appId)}>
                  Uninstall
                </PkgButton>
              )}
            </>
          }
        >
          <p className="font-body text-body-sm text-dark-on-surface whitespace-pre-wrap break-words">
            {metadata.longDescription || metadata.description || 'No description was published in the catalog.'}
          </p>
          {verifyMessage && (
            <Notice tone={verifyMessage.ok ? 'info' : 'warning'}>{verifyMessage.text}</Notice>
          )}
          {!entry && (
            <Notice tone="warning">
              This application is installed but is not present in the active catalog. Launch, disable and uninstall
              still operate on the installed WryxFS files.
            </Notice>
          )}
          {metadata.screenshots.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
              {metadata.screenshots.map((src, index) => (
                <img
                  key={`${index}-${src.slice(0, 24)}`}
                  src={src}
                  alt={`${metadata.name} screenshot ${index + 1}`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-40 object-cover rounded border border-dark-outline-variant/40 bg-dark-surface-container-lowest"
                />
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
            <InfoRow label="Version">{metadata.version}</InfoRow>
            <InfoRow label="Application type">{metadata.type}</InfoRow>
            <InfoRow label="Category">{metadata.category}</InfoRow>
            <InfoRow label="Publisher">{metadata.publisher}</InfoRow>
            <InfoRow label="License">{metadata.license ?? 'Not declared'}</InfoRow>
            <InfoRow label="Catalog source">
              {entry ? (entry.source === 'remote' ? 'Remote registry' : 'Bundled catalog') : 'Not in active catalog'}
            </InfoRow>
            <InfoRow label="Package size">{entry ? formatPkgBytes(entry.size) : 'Unknown'}</InfoRow>
            <InfoRow label="Dependencies">
              {metadata.dependencies.length > 0 ? metadata.dependencies.join(', ') : 'None'}
            </InfoRow>
            <InfoRow label="Entry point">
              <span className="font-mono break-all">{installed?.manifest.entryPoint ?? metadata.entryPoint ?? 'Unknown'}</span>
            </InfoRow>
            <InfoRow label="Homepage">
              {isSafeHomepage(homepage) ? (
                <a
                  href={homepage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-dark-primary underline break-all"
                >
                  {homepage}
                </a>
              ) : (
                'Not declared'
              )}
            </InfoRow>
          </div>
        </Panel>

        <Panel
          title="Installed Package"
          subtitle="Installed into WryxFS and registered with the WryxOS application manager."
        >
          {installed ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
              <InfoRow label="Install path">
                <span className="font-mono break-all">{installed.installPath}</span>
              </InfoRow>
              <InfoRow label="Files">{installed.files.length}</InfoRow>
              <InfoRow label="Installed">{formatTimestamp(installed.installedAt)}</InfoRow>
              <InfoRow label="Updated">{formatTimestamp(installed.updatedAt)}</InfoRow>
              <InfoRow label="Enabled">{installed.enabled ? 'Yes' : 'No'}</InfoRow>
              <InfoRow label="Checksum status">
                <span className="font-mono break-all">{installed.verified ? 'Verified' : 'Mismatch'}</span>
              </InfoRow>
              <div className="sm:col-span-2">
                <InfoRow label="SHA-256">
                  <span className="font-mono break-all">{installed.checksum}</span>
                </InfoRow>
              </div>
            </div>
          ) : (
            <EmptyState icon="download" title="Not installed" body="Install the package to write its files into WryxFS." />
          )}
        </Panel>

        <Panel
          title="Runtime Permissions"
          subtitle="Permissions are enforced by the WryxOS runtime. Changes take effect the next time the application launches."
        >
          {permissions.length === 0 ? (
            <EmptyState icon="lock_open" title="This application declares no WryxFS or IPC permissions." />
          ) : (
            <div className="flex flex-col gap-gutter-xs">
              {permissions.map((permission) => {
                const granted = installed ? pkg.isPermissionGranted(appId, permission) : true;
                return (
                  <div
                    key={permission}
                    className="flex items-center gap-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40 px-gutter-sm py-1.5"
                  >
                    <span className="font-mono text-mono-sm text-dark-on-surface flex-1 break-all">{permission}</span>
                    {installed ? (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={granted}
                        aria-label={`${granted ? 'Revoke' : 'Grant'} ${permission} for ${metadata.name}`}
                        onClick={() => pkg.togglePermission(appId, permission, !granted)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-label text-label-sm transition-colors ${
                          granted
                            ? 'bg-success/15 text-success border-success/40'
                            : 'bg-dark-surface-container-high text-dark-on-surface-variant border-dark-outline-variant/50'
                        }`}
                      >
                        <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                          {granted ? 'check_circle' : 'block'}
                        </span>
                        {granted ? 'Granted' : 'Revoked'}
                      </button>
                    ) : (
                      <span className="font-label text-label-sm text-dark-on-surface-variant">
                        Granted on install unless changed
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
    );
  }

  const target = detail;
  const info = target.info;
  const record =
    target.installedRecord ??
    pkg.linuxInstalled.find((item) => item.name === target.name && item.distro === target.distro);
  const isInstalled = Boolean(record || info?.installed);
  const active = activeQueueTaskFor(pkg.queueTasks, 'linux', target.name);
  const description = info?.description || record?.summary || target.entryDescription || '';
  const installedVersion = info?.installedVersion ?? record?.version;
  const candidateVersion = info?.version;

  return (
    <div className="flex flex-col gap-gutter-sm pb-gutter-sm">
      <div className="flex items-center gap-gutter-sm flex-wrap">
        <PkgButton small onClick={pkg.closeDetail}>
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
            arrow_back
          </span>
          Back
        </PkgButton>
        <div className="w-10 h-10 rounded-md bg-warning/10 border border-warning/35 text-warning flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
            terminal
          </span>
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-gutter-xs flex-wrap">
            <h2 className="font-title text-title-sm text-dark-on-surface truncate font-mono">{target.name}</h2>
            {installedVersion && <span className="font-mono text-mono-xs text-dark-on-surface-variant">v{installedVersion}</span>}
            <OriginBadge origin="linux" />
            {isInstalled ? <StatusPill tone="ok">Installed</StatusPill> : <StatusPill tone="muted">Not installed</StatusPill>}
            {active && <StatusPill tone="warn">{active.stage}</StatusPill>}
          </div>
          <div className="font-mono text-mono-xs text-dark-on-surface-variant">
            Ubuntu APT · {target.distro}
            {candidateVersion && candidateVersion !== installedVersion ? ` · candidate ${candidateVersion}` : ''}
          </div>
        </div>
        <div className="ml-auto">
          <PkgButton small onClick={() => pkg.refreshDetail()} disabled={pkg.detailLoading}>
            {pkg.detailLoading ? 'Loading…' : 'Refresh info'}
          </PkgButton>
        </div>
      </div>

      {pkg.detailError && <ErrorNotice message={pkg.detailError} />}
      {pkg.detailLoading && <IndeterminateBar label="Reading package metadata with apt-cache show in Ubuntu…" />}

      <Panel
        title="Ubuntu Package"
        subtitle={`Package state is confirmed by apt-cache and dpkg-query in ${target.distro}.`}
        actions={
          <>
            {isInstalled && (
              <PkgButton small variant="primary" disabled={Boolean(active)} onClick={() => pkg.launchLinux(target.name, target.distro)}>
                Launch
              </PkgButton>
            )}
            {!isInstalled && (
              <PkgButton
                small
                variant="primary"
                disabled={Boolean(active)}
                onClick={() =>
                  pkg.beginLinuxAction({
                    action: 'install',
                    distro: target.distro,
                    packageName: target.name,
                    name: target.name,
                    version: candidateVersion,
                  })
                }
              >
                Install
              </PkgButton>
            )}
            {isInstalled && (
              <PkgButton
                small
                disabled={Boolean(active)}
                onClick={() =>
                  pkg.beginLinuxAction({
                    action: 'upgrade',
                    distro: target.distro,
                    packageName: target.name,
                    name: target.name,
                    version: candidateVersion ?? installedVersion,
                  })
                }
              >
                Upgrade
              </PkgButton>
            )}
            {isInstalled && (
              <PkgButton
                small
                variant="danger"
                disabled={Boolean(active)}
                onClick={() =>
                  pkg.beginLinuxAction({
                    action: 'remove',
                    distro: target.distro,
                    packageName: target.name,
                    name: target.name,
                    version: installedVersion,
                  })
                }
              >
                Remove
              </PkgButton>
            )}
          </>
        }
      >
        <p className="font-body text-body-sm text-dark-on-surface whitespace-pre-wrap break-words">
          {description || 'No package description was reported by APT.'}
        </p>
        {info ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
            <InfoRow label="Package">{info.name}</InfoRow>
            <InfoRow label="Candidate version">{info.version}</InfoRow>
            <InfoRow label="Installed">
              {info.installed
                ? `Yes${info.installedVersion ? ` (${info.installedVersion})` : ''}`
                : 'No'}
            </InfoRow>
            <InfoRow label="Architecture">{info.architecture ?? 'Unknown'}</InfoRow>
            <InfoRow label="Section">{info.section ?? 'Unknown'}</InfoRow>
            <InfoRow label="Maintainer">{info.maintainer ?? 'Unknown'}</InfoRow>
            <InfoRow label="Installed size">
              {typeof info.installedSizeKb === 'number' && Number.isFinite(info.installedSizeKb)
                ? `${info.installedSizeKb.toLocaleString()} KB`
                : 'Unknown'}
            </InfoRow>
            <InfoRow label="Homepage">
              {isSafeHomepage(info.homepage) ? (
                <a
                  href={info.homepage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-dark-primary underline break-all"
                >
                  {info.homepage}
                </a>
              ) : (
                'Not declared'
              )}
            </InfoRow>
            <div className="sm:col-span-2">
              <InfoRow label="Depends">
                <span className="font-mono break-all">{info.depends ?? 'None declared'}</span>
              </InfoRow>
            </div>
          </div>
        ) : (
          !pkg.detailLoading && (
            <EmptyState
              icon="info"
              title="Package metadata has not been loaded"
              body="Choose Refresh info to query apt-cache show in Ubuntu."
            />
          )
        )}
        {record && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
            <InfoRow label="Installed in dpkg">
              <span className="font-mono">{record.name} {record.version} ({record.architecture})</span>
            </InfoRow>
            <InfoRow label="Install date">Not recorded by dpkg</InfoRow>
          </div>
        )}
        <Notice>
          Installing, upgrading and removing Ubuntu packages uses APT inside WSL2 and requires administrator
          authorization. Launch opens a WSLg desktop window for GUI applications only when WSLg is detected, or a
          WryxSH session for CLI commands.
        </Notice>
      </Panel>
    </div>
  );
};
