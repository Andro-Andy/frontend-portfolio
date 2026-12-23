import type { MotionProps } from 'motion/react';

// Keep all non-essential motion off when the user's device requests it.
export function revealProps(reduced: boolean | null, amount = .12): MotionProps {
  return {
    initial: reduced ? false : { opacity: .55, y: 12 },
    animate: reduced ? { opacity: 1, y: 0 } : undefined,
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount },
    transition: { duration: reduced ? 0 : .42, ease: 'easeOut' },
  };
}

export function entranceProps(reduced: boolean | null, delay = 0): MotionProps {
  return {
    initial: reduced ? false : { opacity: .65, y: 9 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduced ? 0 : .38, delay: reduced ? 0 : delay, ease: 'easeOut' },
  };
}

export function pageProps(reduced: boolean | null): MotionProps {
  return {
    initial: reduced ? false : { opacity: .85, y: 5 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduced ? 0 : .28, ease: 'easeOut' },
  };
}

export function shouldCycleProject({visible,pageVisible,reduced,hovered,focused,paused}: {
  visible: boolean; pageVisible: boolean; reduced: boolean | null;
  hovered: boolean; focused: boolean; paused: boolean;
}): boolean {
  return visible && pageVisible && !reduced && !hovered && !focused && !paused;
}
