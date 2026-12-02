"use client";

import { useEffect, useState } from "react";

/**
 * A static paper field. The former liquid mesh orbs, dot matrix, noise overlay
 * and vignette were decorative filler with no relation to the product; they
 * also rotated forever. The page background now does the same job at no cost.
 */
export function AmbientBackground() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-[-1] bg-[var(--interve-bg-primary)]" />
  );
}
