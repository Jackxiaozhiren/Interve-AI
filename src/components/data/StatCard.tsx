import * as React from "react";
import { cn } from "@/lib/utils";

/* ─── StatCard ─────────────────────────────────────────────────
   全站统一统计卡：icon + label + value + hint。
   来源：shadcn/ui Card + next-shadcn-dashboard Stat grid。
   https://ui.shadcn.com/docs/components/base/card
   https://github.com/shadcndashboard/next-shadcn-dashboard
---------------------------------------------------------------- */

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  /** 0-100 进度条（可选，如通过率/覆盖率） */
  progress?: number;
  className?: string;
}

export function StatCard({ label, value, hint, icon, progress, className }: StatCardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-[var(--interve-border)] bg-white p-5",
        className
      )}
    >
      <div className="flex items-center gap-2">
        {icon && (
          <span className="flex h-5 w-5 shrink-0 items-center justify-center text-[var(--interve-text-secondary)] [&_svg]:h-4 [&_svg]:w-4">
            {icon}
          </span>
        )}
        <p className="text-ui-sm font-normal text-[var(--interve-text-secondary)]">{label}</p>
      </div>
      <p className="mt-3 text-ui-2xl font-medium leading-none tabular-nums text-[var(--interve-text-title)]">{value}</p>
      {typeof progress === "number" && (
        <div
          className="mt-4 h-1 w-full overflow-hidden rounded-full bg-[var(--interve-bg-accent)]"
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${label}进度`}
        >
          <div
            className="h-full rounded-full bg-[var(--interve-brand-accent)] transition-[width] duration-300 ease-[var(--ease-primary)]"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
      {hint && <p className="mt-2 text-xs leading-5 text-[var(--interve-text-secondary)]">{hint}</p>}
    </div>
  );
}
