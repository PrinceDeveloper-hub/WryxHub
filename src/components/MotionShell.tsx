import React from 'react';
import { motion } from 'framer-motion';

export const VIEW_TRANSITION = {
  duration: 0.22,
  ease: [0.22, 1, 0.36, 1] as const,
};

interface MotionViewProps {
  children: React.ReactNode;
  className?: string;
  'aria-label'?: string;
}

export const MotionMain: React.FC<MotionViewProps> = ({
  children,
  className = '',
  'aria-label': ariaLabel,
}) => (
  <motion.main
    aria-label={ariaLabel}
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={VIEW_TRANSITION}
    className={className}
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
    initial={{ opacity: 0, x: 10 }}
    animate={{ opacity: 1, x: 0 }}
    transition={{ ...VIEW_TRANSITION, delay: 0.04 }}
    className={className}
  >
    {children}
  </motion.aside>
);
