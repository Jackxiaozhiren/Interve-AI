"use client";

import React from "react";

interface SpotlightCardProps extends React.PropsWithChildren {
  className?: string;
  onClick?: () => void;
  role?: string;
  tabIndex?: number;
  onKeyDown?: React.KeyboardEventHandler;
  /** Retained for API compatibility; no decorative spotlight is drawn. */
  spotlightColor?: string;
  /** Retained for API compatibility; cards no longer scale on hover. */
  hoverScale?: number;
  /** Retained for API compatibility. */
  tapScale?: number;
  /** Retained for API compatibility. */
  animateInView?: boolean;
}

/**
 * A plain raised surface on the paper ramp. The former 3D tilt, spring and two
 * radial spotlight layers were decoration that said nothing about the product;
 * hover now stays inside the palette as a one-step surface change.
 */
export function SpotlightCard({
  children,
  className = "",
  onClick,
  role,
  tabIndex,
  onKeyDown,
}: SpotlightCardProps) {
  return (
    <div
      onClick={onClick}
      role={role || (onClick ? "button" : undefined)}
      tabIndex={tabIndex ?? (onClick ? 0 : undefined)}
      onKeyDown={onKeyDown ?? (onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined)}
      className={`rounded-xl border border-[var(--interve-border)] bg-white transition-colors duration-150 ease-[var(--ease-primary)] ${onClick ? "hover:bg-[var(--interve-bg-secondary)] cursor-pointer" : ""} ${className}`}
    >
      <div className="h-full w-full">
        {children}
      </div>
    </div>
  );
}
