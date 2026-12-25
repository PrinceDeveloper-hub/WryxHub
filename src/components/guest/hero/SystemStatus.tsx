import { motion } from 'framer-motion';
import { ScrambleBadge } from '../PrecisionWidgets';
import { RiveIconPlaceholder } from '../RiveIcon';

/**
 * Top two system status pills in the left hero column:
 * 1. SYS · WEBRTC MESH · 11.4MS
 * 2. WRYXOS 6.12 LTS
 */
export function SystemStatus() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-wrap items-center gap-[8px]"
    >
      <ScrambleBadge
        text="SYS · WEBRTC MESH · 11.4MS"
        dotColor="var(--status-live)"
        className="h-[26px] !px-[11px] !py-0 !text-[10px] tracking-[0.09em] rounded-full"
      />
      <span
        className="inline-flex items-center gap-[6px] h-[26px] px-[11px] rounded-full text-[10px] font-medium type-telemetry tracking-[0.09em] select-none"
        style={{
          backgroundColor: 'var(--surface-2)',
          border: '1px solid var(--line)',
          color: 'var(--ink-2)',
        }}
      >
        <RiveIconPlaceholder kind="wryxos-status" className="w-[12px] h-[12px]" />
        <span>WRYXOS 6.12 LTS</span>
      </span>
    </motion.div>
  );
}
