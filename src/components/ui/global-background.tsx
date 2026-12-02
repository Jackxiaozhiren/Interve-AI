"use client";

import React from "react";

/**
 * A static paper field behind the auth pages. The former fluid mesh blobs,
 * dot grid, cursor spotlight, noise and parallax were decorative filler that
 * moved forever and said nothing about the product. The `animated` prop is
 * retained for API compatibility but is now a no-op.
 */
export function GlobalBackground({ animated: _animated = true }: { animated?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 bg-[var(--interve-bg-primary)]" aria-hidden="true" />
  );
}
