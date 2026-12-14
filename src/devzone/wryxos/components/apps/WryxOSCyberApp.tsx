import { useState } from 'react';
import { CyberLog } from '../../types/os';

interface WryxOSCyberAppProps {
  firewallActive: boolean;
  cyberLogs: CyberLog[];
  onToggleFirewall: () => void;
  onRunAudit: () => Promise<void>;
}

export function WryxOSCyberApp({
  firewallActive,
  cyberLogs,
  onToggleFirewall,
  onRunAudit,
}: WryxOSCyberAppProps) {
  const [tab, setTab] = useState<'overview' | 'network' | 'logs' | 'privacy'>('overview');
  const [scanning, setScanning] = useState(false);
  const [permissions, setPermissions] = useState([
    { app: 'WryxOS Browser', scope: 'Camera & Mic', level: 'Ask' },
    { app: 'WryxOS Terminal', scope: 'Enclave Access', level: 'Granted' },
    { app: 'WryxOS Store', scope: 'Network Only', level: 'Restricted' },
  ]);

  const score = firewallActive ? 98 : 74;

  const handleScan = async () => {
    if (scanning) return;
    setScanning(true);
    await onRunAudit();
    setScanning(false);
  };

  const cyclePermission = (idx: number) => {
    const order = ['Ask', 'Granted', 'Restricted'];
    setPermissions((prev) =>
      prev.map((p, i) =>
        i === idx ? { ...p, level: order[(order.indexOf(p.level) + 1) % order.length] } : p
      )
    );
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="px-gutter-lg py-gutter-sm border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
        <div className="flex items-center gap-gutter-xs">
          {(['overview', 'network', 'logs', 'privacy'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-gutter-md py-1 rounded-DEFAULT font-label text-label-lg capitalize transition-colors ${
                tab === t
                  ? 'bg-light-primary text-light-on-primary dark:bg-cyber-neon dark:text-dark-on-tertiary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleScan}
          disabled={scanning}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-1 rounded-DEFAULT bg-cyber-neon text-dark-on-tertiary font-label text-label-lg hover:opacity-90 disabled:opacity-70"
        >
          <span className={`material-symbols-outlined text-[16px] ${scanning ? 'animate-spin' : ''}`}>
            radar
          </span>
          <span>{scanning ? 'Scanning...' : 'Run Safe Audit'}</span>
        </button>
      </div>

      <div className="flex-1 p-gutter-lg overflow-y-auto wryxos-scroll space-y-gutter-lg">
        {tab === 'overview' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <div className="p-gutter-lg rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Security Score
                </div>
                <div className="font-display text-headline-lg text-cyber-neon tabular-nums mt-1">
                  {score} / 100
                </div>
                <div className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                  {firewallActive ? 'Optimal posture' : 'Firewall paused'}
                </div>
              </div>

              <div className="p-gutter-lg rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex flex-col justify-between">
                <div>
                  <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Zero-Trust Firewall
                  </div>
                  <div className="font-headline text-title-lg mt-1">
                    {firewallActive ? 'Active & Enforced' : 'Disabled'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleFirewall}
                  className={`mt-gutter-sm px-gutter-md py-1 rounded-DEFAULT font-label text-label-sm ${
                    firewallActive
                      ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
                      : 'bg-cyber-neon text-dark-on-tertiary'
                  }`}
                >
                  {firewallActive ? 'Pause Firewall' : 'Enable Firewall'}
                </button>
              </div>

              <div className="p-gutter-lg rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Threat Telemetry
                </div>
                <div className="font-headline text-title-lg text-cyan-glow mt-1">
                  0 Active Threats
                </div>
                <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 tabular-nums">
                  14 blocked probes (24h)
                </div>
              </div>
            </div>

            <div className="p-gutter-lg rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50">
              <div className="font-headline text-title-md mb-gutter-sm">
                Simulated Network Topology
              </div>
              <svg viewBox="0 0 540 130" className="w-full h-32">
                <line
                  x1="80"
                  y1="65"
                  x2="270"
                  y2="65"
                  stroke="#06B6D4"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                <line x1="270" y1="65" x2="450" y2="30" stroke="#10B981" strokeWidth="2" />
                <line x1="270" y1="65" x2="450" y2="100" stroke="#10B981" strokeWidth="2" />
                <circle cx="80" cy="65" r="22" fill="#005EA3" />
                <text
                  x="80"
                  y="69"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="11"
                  fontFamily="Space Mono"
                >
                  WAN
                </text>
                <circle cx="270" cy="65" r="26" fill="#00694A" />
                <text
                  x="270"
                  y="69"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="10"
                  fontFamily="Space Mono"
                >
                  SHIELD
                </text>
                <circle cx="450" cy="30" r="18" fill="#102034" stroke="#06B6D4" strokeWidth="2" />
                <text
                  x="450"
                  y="34"
                  textAnchor="middle"
                  fill="#D3E4FE"
                  fontSize="9"
                  fontFamily="Space Mono"
                >
                  HOST
                </text>
                <circle cx="450" cy="100" r="18" fill="#102034" stroke="#10B981" strokeWidth="2" />
                <text
                  x="450"
                  y="104"
                  textAnchor="middle"
                  fill="#D3E4FE"
                  fontSize="9"
                  fontFamily="Space Mono"
                >
                  VAULT
                </text>
              </svg>
            </div>
          </>
        )}

        {tab === 'network' && (
          <div className="space-y-gutter-sm">
            <div className="font-headline text-title-md">Connected Devices (Simulated)</div>
            {[
              { name: 'WryxOS Workstation', ip: '10.8.0.2', mac: 'A4:83:E7:19:02:FF', status: 'Verified' },
              { name: 'WryxOSGateway Router', ip: '192.168.1.1', mac: '00:1A:2B:3C:4D:5E', status: 'Verified' },
              { name: 'YubiKey Enclave', ip: 'USB-C Bus 02', mac: 'HW-TOKEN', status: 'Trusted' },
            ].map((d) => (
              <div
                key={d.name}
                className="flex items-center justify-between p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40"
              >
                <div>
                  <div className="font-label text-label-lg">{d.name}</div>
                  <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {d.ip} • {d.mac}
                  </div>
                </div>
                <span className="px-gutter-sm py-0.5 rounded-full bg-cyber-neon/15 text-cyber-neon font-mono text-mono-sm">
                  {d.status}
                </span>
              </div>
            ))}
          </div>
        )}

        {tab === 'logs' && (
          <div className="space-y-gutter-xs font-mono text-mono-sm">
            {cyberLogs.map((l, idx) => (
              <div
                key={idx}
                className="p-gutter-sm rounded-DEFAULT bg-light-surface-container-low dark:bg-dark-surface-container flex items-center gap-gutter-md"
              >
                <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                  {l.time}
                </span>
                <span
                  className={`font-bold shrink-0 ${
                    l.level === 'PASS' ? 'text-cyber-neon' : 'text-cyan-glow'
                  }`}
                >
                  [{l.level}]
                </span>
                <span>{l.msg}</span>
              </div>
            ))}
          </div>
        )}

        {tab === 'privacy' && (
          <div className="space-y-gutter-sm">
            <div className="font-headline text-title-md">App Permission Sandbox</div>
            {permissions.map((p, idx) => (
              <div
                key={p.app}
                className="flex items-center justify-between p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40"
              >
                <div>
                  <div className="font-label text-label-lg">{p.app}</div>
                  <div className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {p.scope}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => cyclePermission(idx)}
                  className="px-gutter-md py-1 rounded-DEFAULT bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm hover:opacity-85"
                >
                  {p.level}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
