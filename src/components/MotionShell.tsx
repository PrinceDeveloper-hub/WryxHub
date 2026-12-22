import React from 'react';
import { motion } from 'framer-motion';
import { silk, silkTransition } from '@/lib/motion';

export const VIEW_TRANSITION = silkTransition.base;

interface MotionViewProps {
  children: React.ReactNode;
  className?: string;
  'aria-label'?: string;
  /** Let the pane shrink inside a locked mobile viewport (e.g. pinned chat). */
  fillHeight?: boolean;
}

export const MotionMain: React.FC<MotionViewProps> = ({
  children,
  className = '',
  'aria-label': ariaLabel,
  fillHeight = false,
}) => (
  <motion.main
    aria-label={ariaLabel}
    {...silk.entrance}
    className={`${fillHeight ? 'flex-1 min-h-0' : 'shrink-0 lg:shrink'} min-w-0 ${className}`}
  >
    {children}
  </motion.main>
);

export const MotionAside: React.FC<MotionViewProps> = ({
  children,
  className = '',
  'aria-label': ariaLabel,
}) => (
  <motion.aside
    aria-label={ariaLabel}
    {...silk.entranceAside}
    className={`shrink-0 lg:shrink min-w-0 ${className}`}
  >
    {children}
  </motion.aside>
);
