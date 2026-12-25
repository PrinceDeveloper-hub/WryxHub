import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

export interface HeroActionsProps {
  onStartZone: () => void;
  onExploreArsenal: () => void;
}

/**
 * Side-by-side compact hero CTAs:
 * - Primary: "Start Your Zone →" (lime pill, 44px height, subtle hover glow)
 * - Secondary: "Explore Arsenal" (dark translucent pill, thin border, matching height)
 */
export function HeroActions({ onStartZone, onExploreArsenal }: HeroActionsProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.54, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-wrap items-center gap-[12px]"
    >
      <button
        type="button"
        data-cursor="Start"
        onClick={onStartZone}
        className="group relative overflow-hidden h-[44px] px-[22px] rounded-full text-[13.5px] font-semibold inline-flex items-center gap-[8px] transition-all duration-200 hover:brightness-105 hover:-translate-y-[1px] active:translate-y-[0.5px] wryx-focus"
        style={{
          backgroundColor: 'var(--accent-fill)',
          color: 'var(--on-accent)',
          boxShadow:
            '0 0 0 1px rgba(255, 255, 255, 0.14) inset, 0 8px 24px -8px rgba(181, 244, 92, 0.42)',
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/30 blur-[2px] opacity-0 group-hover:opacity-100"
          style={{ animation: 'shimmer-sweep 1.15s ease-out infinite' }}
        />
        <span className="relative z-10">Start Your Zone</span>
        <ArrowRight
          className="relative z-10 w-[15px] h-[15px] transition-transform duration-200 group-hover:translate-x-[2px]"
          strokeWidth={2.2}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        data-cursor="Explore"
        onClick={onExploreArsenal}
        className="h-[44px] px-[22px] rounded-full text-[13.5px] font-medium inline-flex items-center justify-center transition-all duration-200 hover:-translate-y-[1px] hover:border-[var(--line-strong)] active:translate-y-[0.5px] wryx-focus"
        style={{
          backgroundColor: 'var(--surface)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
          border: '1px solid var(--line)',
          color: 'var(--ink)',
        }}
      >
        <span>Explore Arsenal</span>
      </button>
    </motion.div>
  );
}
