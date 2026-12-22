import type { MotionProps, Transition } from 'framer-motion';

/**
 * Centralized WryxHub motion system — single personality seed: **Silk**.
 *
 * Smooth, fluid, composed transitions shared across the workspace shell,
 * drawers, modals, popovers, and view transitions. Always spread these recipes
 * (`{...silk.entrance}`) instead of inlining transition values.
 *
 * Paired with `<MotionConfig reducedMotion="user">` at the app root so every
 * sequence respects `prefers-reduced-motion`.
 */
export const SILK_EASE = [0.22, 1, 0.36, 1] as const;

export const silkTransition = {
  base: { duration: 0.28, ease: SILK_EASE } satisfies Transition,
  fast: { duration: 0.18, ease: SILK_EASE } satisfies Transition,
  drawer: { duration: 0.32, ease: SILK_EASE } satisfies Transition,
  layout: { type: 'spring', stiffness: 320, damping: 32, mass: 0.9 } satisfies Transition,
};

export const silk = {
  /** Smooth entrance for views, sections, and content surfaces. */
  entrance: {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: silkTransition.base,
  } satisfies MotionProps,

  /** Subtle side entrance for right rail panels. */
  entranceAside: {
    initial: { opacity: 0, x: 10 },
    animate: { opacity: 1, x: 0 },
    transition: { ...silkTransition.base, delay: 0.04 },
  } satisfies MotionProps,

  /** Smooth fade-and-settle exit for AnimatePresence surfaces. */
  exit: {
    exit: { opacity: 0, y: 6, transition: silkTransition.fast },
  } satisfies MotionProps,

  /** Composed collapsible accordion / dropdown height reveal. */
  accordion: {
    initial: { opacity: 0, height: 0, y: -6 },
    animate: { opacity: 1, height: 'auto', y: 0 },
    exit: { opacity: 0, height: 0, y: -6 },
    transition: silkTransition.base,
  } satisfies MotionProps,

  /** Crisp popover / menu reveal. */
  popover: {
    initial: { opacity: 0, y: -6, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: -4, scale: 0.97 },
    transition: silkTransition.fast,
  } satisfies MotionProps,

  /** Upward popover reveal (e.g. sidebar profile menu). */
  popoverUp: {
    initial: { opacity: 0, y: 8, scale: 0.97 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: { opacity: 0, y: 6, scale: 0.97 },
    transition: silkTransition.fast,
  } satisfies MotionProps,

  /** Modal card entrance & exit. */
  modal: {
    initial: { opacity: 0, scale: 0.96, y: 12 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.97, y: 8 },
    transition: silkTransition.base,
  } satisfies MotionProps,

  /** Dimmed backdrop fade. */
  backdrop: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: silkTransition.fast,
  } satisfies MotionProps,

  /** Left slide-over navigation drawer (mobile). */
  drawerLeft: {
    initial: { x: '-100%' },
    animate: { x: 0 },
    exit: { x: '-100%' },
    transition: silkTransition.drawer,
  } satisfies MotionProps,

  /** Right slide-over panel drawer (mobile chat / party panel). */
  drawerRight: {
    initial: { x: '100%' },
    animate: { x: 0 },
    exit: { x: '100%' },
    transition: silkTransition.drawer,
  } satisfies MotionProps,

  /** Calm hover lift for interactive cards / controls. */
  hover: {
    whileHover: { scale: 1.015 },
    transition: silkTransition.fast,
  } satisfies MotionProps,

  /** Tactile nav item nudge. */
  navHover: {
    whileHover: { x: 2 },
    whileTap: { scale: 0.985 },
    transition: silkTransition.fast,
  } satisfies MotionProps,

  /** Smooth press feedback for buttons and pills. */
  press: {
    whileTap: { scale: 0.97 },
    transition: silkTransition.fast,
  } satisfies MotionProps,

  /** Smooth FLIP layout transition. */
  layout: {
    layout: true,
    transition: silkTransition.layout,
  } satisfies MotionProps,
} as const;
