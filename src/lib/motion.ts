import { Variants, Transition } from "framer-motion";

/* ═══════════════════════════════════════
   Interve AI — Motion Configuration

   One easing curve, one small entrance, no blur or scale gymnastics.
   CSS and JS share cubic-bezier(0.22, 1, 0.36, 1).
   ═══════════════════════════════════════ */

/** Standard easing — 200ms, used for most UI transitions */
export const easePrimary: Transition = {
  type: "tween",
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1],
};

/** Aliases retained for callers; all resolve to the same curve. */
export const springConfig: Transition = easePrimary;
export const easeSlowConfig: Transition = { type: "tween", duration: 0.32, ease: [0.22, 1, 0.36, 1] };
export const slowSpringConfig: Transition = easeSlowConfig;
export const easeFastConfig: Transition = { type: "tween", duration: 0.14, ease: [0.22, 1, 0.36, 1] };
export const bouncySpringConfig: Transition = easeFastConfig;

// One short entrance: a small fade and rise, never from different directions.
export const fadeUpVariant: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { ...easePrimary, staggerChildren: 0.05 },
  },
};

export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.05 } },
};

export const bentoCardVariant: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { ...easePrimary } },
};

export const bentoContainerVariant: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05, delayChildren: 0.04 } },
};

export const waterfallVariant: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { ...easeSlowConfig } },
};

export const waterfallContainerVariant: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.05, delayChildren: 0.04 } },
};

export const scrollRevealVariant: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { ...easePrimary } },
};

export const glassHoverVariant = {
  rest: { opacity: 1, y: 0 },
  hover: { opacity: 1, y: 0, transition: easePrimary },
  tap: { opacity: 1, y: 0, transition: easeFastConfig },
};
