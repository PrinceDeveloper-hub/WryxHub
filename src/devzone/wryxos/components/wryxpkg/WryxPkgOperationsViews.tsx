//! WryxPKG operations views: Updates, Installation Queue and History.
//!
//! These views only render values reported by the services. Updates for
//! WryxOS packages and Ubuntu APT packages are deliberately kept separate.

import React from 'react';
import type { PkgAction, PkgQueueTask } from '../../system';
import type { WryxPkgController } from './types';
import {
  activeQueueTaskFor,
  EmptyState,
  ErrorNotice,
  formatDuration,
  formatTimestamp,
  IndeterminateBar,
  isActiveStage,
  Notice,
  OriginBadge,
  Panel,
  PkgButton,
  StageBadge,
  StatusPill,
} from './PkgUi';

function queueTaskElapsed(task: PkgQueueTask): number {
  const start = task.startedAt ?? task.queuedAt;
  return Math.max(0, Date.now() - start);
}

function LinuxUpdateButton({
  pkg,
  distro,
  name,
  version,
}: {
  pkg: WryxPkgController;
  distro: string;
  name: string;
  version: string;
}) {
  const active = activeQueueTaskFor(pkg.queueTasks, 'linux', name);
  return (
    <PkgButton
      small
      variant="primary"
      disabled={Boolean(active)}
      onClick={() =>
        pkg.beginLinuxAction({
          action: 'upgrade',
          distro,
          packageName: name,
          name,
          version,
        })
      }
    >
      Upgrade
    </PkgButton>
  );
}

export const UpdatesView: React.FC<{ pkg: WryxPkgController }> = ({ pkg }) => {
  const report = pkg.linuxReport;
  const distro = report?.distro ?? null;
  const aptReady = Boolean(distro && report?.environment?.aptAvailable);

  return (
    <div className="flex flex-col gap-gutter-sm pb-gutter-sm">
      <Panel
        title="WryxOS Application Updates"
        subtitle="A WryxOS update exists only when the active catalog declares a newer version than the installed package in WryxFS."
        actions={
          <PkgButton
            small
            onClick={() => pkg.refreshWryxosUpdates()}
            disabled={pkg.wryxosUpdatesLoading}
          >
            {pkg.wryxosUpdatesLoading ? 'Checking…' : 'Check for updates'}
          </PkgButton>
        }
      >
        {pkg.wryxosUpdatesError && <ErrorNotice message={pkg.wryxosUpdatesError} />}
        {pkg.wryxosUpdatesLoading && pkg.wryxosUpdates.length === 0 ? (
          <EmptyState icon="hourglass_top" title="Comparing installed WryxOS packages with the catalog…" />
        ) : pkg.wryxosUpdates.length === 0 ? (
          <EmptyState
            icon="verified"
            title="No WryxOS updates available"
            body="Installed WryxOS packages match the newest versions in the active catalog."
          />
        ) : (
          <div className="flex flex-col gap-gutter-xs">
            {pkg.wryxosUpdates.map((update) => {
              const active = activeQueueTaskFor(pkg.queueTasks, 'wryxos', update.packageId);
              return (
                <div
                  key={update.packageId}
                  className="flex items-center gap-gutter-sm flex-wrap rounded-md bg-dark-surface-container-high/50 border border-dark-outline-variant/40 px-gutter-sm py-2"
                >
                  <div className="flex-1 min-w-[180px]">
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      <span className="font-title text-title-xs text-dark-on-surface">{update.name}</span>
                      <OriginBadge origin="wryxos" />
                      {active && <StageBadge stage={active.stage} />}
                    </div>
                    <div className="font-mono text-mono-xs text-dark-on-surface-variant">
                      v{update.installedVersion} → v{update.latestVersion}
                    </div>
                  </div>
                  <PkgButton
                    small
                    variant="primary"
                    disabled={Boolean(active)}
                    onClick={() => pkg.updateWryxos(update.packageId)}
                  >
                    Update to {update.latestVersion}
                  </PkgButton>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel
        title="Ubuntu APT Updates"
        subtitle="Upgrades are applied one package at a time with apt-get --only-upgrade. WryxPKG never runs a whole-distribution upgrade automatically."
        actions={
          aptReady ? (
            <PkgButton
              small
              onClick={() => pkg.refreshLinuxUpdates()}
              disabled={pkg.linuxUpdatesLoading}
            >
              {pkg.linuxUpdatesLoading ? 'Checking…' : 'Check for APT updates'}
            </PkgButton>
          ) : undefined
        }
      >
        {!aptReady ? (
          <EmptyState
            icon="computer"
            title={distro ? 'APT is not available in this distribution' : 'Ubuntu integration has not been checked'}
            body={
              distro
                ? 'WryxPKG only reports updates for APT packages and never fakes results.'
                : 'Open the Linux Applications tab and check Ubuntu integration first. WSL is only started when you ask.'
            }
          />
        ) : (
          <>
            <div className="flex items-center gap-gutter-xs flex-wrap">
              <OriginBadge origin="linux" />
              <span className="font-mono text-mono-xs text-dark-on-surface-variant">{distro}</span>
              {pkg.linuxUpdatesLoaded && (
                <StatusPill tone={pkg.linuxUpdates.length > 0 ? 'warn' : 'ok'}>
                  {pkg.linuxUpdates.length > 0
                    ? `${pkg.linuxUpdates.length} upgradeable package${pkg.linuxUpdates.length === 1 ? '' : 's'}`
                    : 'APT reported no upgrades'}
                </StatusPill>
              )}
            </div>
            {pkg.linuxUpdatesError && <ErrorNotice message={pkg.linuxUpdatesError} />}
            {pkg.linuxUpdatesLoading ? (
              <>
                <IndeterminateBar label="Running read-only apt-get dry run in Ubuntu to list upgradeable packages…" />
                <EmptyState icon="hourglass_top" title="Checking APT for upgrades…" />
              </>
            ) : !pkg.linuxUpdatesLoaded ? (
              <EmptyState
                icon="update"
                title="APT updates have not been checked yet"
                body="Choose “Check for APT updates” to run a read-only apt-get dry run inside Ubuntu."
              />
            ) : pkg.linuxUpdates.length === 0 ? (
              <EmptyState
                icon="verified"
                title="No APT upgrades reported"
                body="APT found no upgradeable packages with the current package indexes. Update the APT index if it may be stale."
              />
            ) : (
              <div className="flex flex-col divide-y divide-dark-outline-variant/25 border border-dark-outline-variant/40 rounded overflow-hidden">
                {pkg.linuxUpdates.map((item) => {
                  const active = activeQueueTaskFor(pkg.queueTasks, 'linux', item.name);
                  return (
                    <div
                      key={item.name}
                      className="flex items-center gap-gutter-sm flex-wrap px-gutter-sm py-1.5 bg-dark-surface-container-low/40"
                    >
                      <div className="flex-1 min-w-[180px]">
                        <div className="flex items-center gap-gutter-xs flex-wrap">
                          <span className="font-mono text-mono-sm text-dark-on-surface">{item.name}</span>
                          {active && <StageBadge stage={active.stage} />}
                        </div>
                        <div className="font-mono text-mono-xs text-dark-on-surface-variant">
                          {item.currentVersion} → {item.candidateVersion}
                        </div>
                      </div>
                      <LinuxUpdateButton
                        pkg={pkg}
                        distro={distro as string}
                        name={item.name}
                        version={item.candidateVersion}
                      />
                    </div>
                  );
                })}
              </div>
            )}
            <Notice tone="warning">
              APT metadata can be stale. Run “Update APT index” from the Linux tab before upgrading if versions look
              old. Each package upgrade is confirmed by apt-get/dpkg and recorded in history.
            </Notice>
          </>
        )}
      </Panel>
    </div>
  );
};

export const QueueView: React.FC<{ pkg: WryxPkgController }> = ({ pkg }) => {
  const tasks = pkg.queueTasks;
  const finishedCount = tasks.filter((task) => !isActiveStage(task.stage)).length;

  return (
    <div className="flex flex-col gap-gutter-sm pb-gutter-sm" data-queue-tick={pkg.queueTick}>
      <Panel
        title="Installation Queue"
        subtitle="Operations run one at a time. Stages reflect real boundaries; APT commands run to completion once started."
        actions={
          <>
            <PkgButton
              small
              variant="ghost"
              onClick={() => pkg.setActiveTab('history')}
            >
              View history
            </PkgButton>
            <PkgButton
              small
              disabled={finishedCount === 0}
              onClick={() => pkg.clearFinishedTasks()}
            >
              Clear finished ({finishedCount})
            </PkgButton>
          </>
        }
      >
        {tasks.length === 0 ? (
          <EmptyState
            icon="queue"
            title="The installation queue is empty"
            body="Install or update a WryxOS application, or install/remove/upgrade an Ubuntu package to see real progress here."
          />
        ) : (
          <div className="flex flex-col gap-gutter-xs">
            {tasks.map((task) => {
              const active = isActiveStage(task.stage);
              const canCancel = active && !task.cancelRequested && (task.stage === 'Waiting' || task.origin === 'wryxos');
              const linuxActive = active && task.origin === 'linux';
              return (
                <div
                  key={task.id}
                  className="rounded-md border border-dark-outline-variant/40 bg-dark-surface-container-high/40 p-gutter-sm flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-start justify-between gap-gutter-sm flex-wrap">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-gutter-xs flex-wrap">
                        <OriginBadge origin={task.origin} />
                        <span className="font-title text-title-xs text-dark-on-surface truncate">{task.name}</span>
                        <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                          {task.action === 'update' ? 'Update' : task.action === 'install' ? 'Install' : task.action === 'remove' ? 'Remove' : task.action === 'upgrade' ? 'Upgrade' : task.action === 'update_index' ? 'Update APT index' : 'Clean APT cache'}
                        </span>
                        {task.version && <span className="font-mono text-mono-xs text-dark-on-surface-variant">v{task.version}</span>}
                        <StageBadge stage={task.stage} />
                        {task.cancelRequested && <StatusPill tone="warn">Stop requested</StatusPill>}
                      </div>
                      <div className="font-mono text-mono-xs text-dark-on-surface-variant/80 break-words mt-0.5">
                        {task.source}
                        {task.distro ? ` · ${task.distro}` : ''}
                      </div>
                      {task.detail && (
                        <div className="font-body text-body-xs text-dark-on-surface-variant mt-0.5 break-words">
                          {task.detail}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                        {active
                          ? `Elapsed ${formatDuration(queueTaskElapsed(task))}`
                          : `Finished ${formatTimestamp(task.finishedAt)}`}
                      </span>
                      <span className="font-mono text-mono-xs text-dark-on-surface-variant/70">
                        Queued {formatTimestamp(task.queuedAt)}
                        {typeof task.durationMs === 'number' ? ` · took ${formatDuration(task.durationMs)}` : ''}
                      </span>
                    </div>
                  </div>

                  {active && (
                    <IndeterminateBar
                      label={
                        linuxActive
                          ? 'APT does not report percentages. The result is recorded only after apt-get and dpkg confirm it.'
                          : 'Progress is indeterminate; stages update at verified installation boundaries.'
                      }
                    />
                  )}

                  {task.error && <ErrorNotice message={task.error} />}

                  <div className="flex items-center gap-gutter-xs flex-wrap">
                    {canCancel && (
                      <PkgButton
                        small
                        variant="danger"
                        onClick={() => pkg.cancelTask(task.id)}
                      >
                        {task.stage === 'Waiting' ? 'Cancel queued task' : 'Cancel at next safe boundary'}
                      </PkgButton>
                    )}
                    {linuxActive && !task.cancelRequested && (
                      <span className="font-body text-body-xs text-dark-on-surface-variant">
                        apt-get cannot be safely cancelled mid-transaction; close nothing and let it finish to see the
                        real result.
                      </span>
                    )}
                    {task.logs.length > 0 && (
                      <details className="w-full">
                        <summary className="cursor-pointer font-label text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface">
                          Show operation output ({task.logs.length})
                        </summary>
                        <pre className="mt-1 max-h-48 overflow-auto rounded bg-dark-surface-container-lowest border border-dark-outline-variant/40 p-2 font-mono text-mono-xs text-dark-on-surface-variant whitespace-pre-wrap break-words">
                          {task.logs.join('\n\n')}
                        </pre>
                      </details>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
};

function actionLabel(action: PkgAction): string {
  switch (action) {
    case 'install':
      return 'Install';
    case 'update':
      return 'Update';
    case 'remove':
      return 'Remove';
    case 'upgrade':
      return 'Upgrade';
    case 'update_index':
      return 'Update APT index';
    case 'clean_cache':
      return 'Clean APT cache';
    default:
      return action;
  }
}

export const HistoryView: React.FC<{ pkg: WryxPkgController }> = ({ pkg }) => {
  const history = pkg.history;
  return (
    <div className="flex flex-col gap-gutter-sm pb-gutter-sm">
      <Panel
        title="Download & Installation History"
        subtitle="Recorded source, version, result and bounded logs for completed, failed and cancelled operations. Credentials are never recorded."
        actions={
          <>
            <PkgButton small onClick={() => pkg.refreshHistory()}>
              Refresh
            </PkgButton>
            <PkgButton
              small
              variant="danger"
              disabled={history.length === 0}
              onClick={() => pkg.clearHistory()}
            >
              Clear history
            </PkgButton>
          </>
        }
      >
        {history.length === 0 ? (
          <EmptyState
            icon="history"
            title="No installation history yet"
            body="Finished, failed and cancelled operations are recorded here with their origin and source."
          />
        ) : (
          <div className="flex flex-col gap-gutter-xs">
            {history.map((entry) => (
              <div
                key={entry.id}
                className="rounded-md border border-dark-outline-variant/40 bg-dark-surface-container-high/40 p-gutter-sm flex flex-col gap-gutter-xs"
              >
                <div className="flex items-start justify-between gap-gutter-sm flex-wrap">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-gutter-xs flex-wrap">
                      <OriginBadge origin={entry.origin} />
                      <span className="font-title text-title-xs text-dark-on-surface truncate">{entry.name}</span>
                      <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                        {actionLabel(entry.action)}
                        {entry.version ? ` · v${entry.version}` : ''}
                      </span>
                      <StatusPill
                        tone={
                          entry.result === 'Completed' ? 'ok' : entry.result === 'Failed' ? 'bad' : 'warn'
                        }
                      >
                        {entry.result}
                      </StatusPill>
                    </div>
                    <div className="font-mono text-mono-xs text-dark-on-surface-variant/80 break-words mt-0.5">
                      {entry.source}
                      {entry.distro ? ` · ${entry.distro}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono text-mono-xs text-dark-on-surface-variant">
                    <div>{formatTimestamp(entry.timestamp)}</div>
                    <div className="text-dark-on-surface-variant/70">{formatDuration(entry.durationMs)}</div>
                  </div>
                </div>
                {entry.error && <ErrorNotice message={entry.error} />}
                {entry.logs.length > 0 && (
                  <details>
                    <summary className="cursor-pointer font-label text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface">
                      Show output ({entry.logs.length})
                    </summary>
                    <pre className="mt-1 max-h-48 overflow-auto rounded bg-dark-surface-container-lowest border border-dark-outline-variant/40 p-2 font-mono text-mono-xs text-dark-on-surface-variant whitespace-pre-wrap break-words">
                      {entry.logs.join('\n\n')}
                    </pre>
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
};
