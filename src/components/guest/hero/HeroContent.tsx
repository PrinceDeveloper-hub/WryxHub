import { motion } from 'framer-motion';

/**
 * Exact three-line hero headline & supporting copy matching the target composition:
 * - Modern sans-serif, ~50px on 1440px desktop, tight line height, subtle negative tracking
 * - Only "hang out." highlighted in luminous lime green (#B5F45C)
 * - Description ~15.5px muted gray, max width 490px
 */
export function HeroContent() {
  return (
    <div className="flex flex-col gap-[18px]">
      <motion.h1
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.62, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
        className="font-semibold text-[36px] sm:text-[44px] lg:text-[50px] leading-[1.07] tracking-[-0.032em]"
        style={{
          color: 'var(--ink)',
          fontFamily: 'var(--font-display)',
        }}
      >
        <span className="block">Where squads, builders,</span>
        <span className="block">and friends actually</span>
        <span className="block" style={{ color: 'var(--accent-text)' }}>
          hang out.
        </span>
      </motion.h1>

      <motion.p
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.58, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="text-[15px] sm:text-[15.5px] leading-[1.6] max-w-[490px]"
        style={{
          color: 'var(--ink-2)',
          fontFamily: 'var(--font-body)',
        }}
      >
        Voice rooms, 60fps screen sharing, and WryxOS Linux workspaces—unified in one calm,
        keyboard-first surface built for long sessions.
      </motion.p>
    </div>
  );
}
