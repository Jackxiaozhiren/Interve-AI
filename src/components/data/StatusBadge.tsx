import * as React from "react";
import { cn } from "@/lib/utils";

/* ─── StatusBadge ──────────────────────────────────────────────
   全站统一状态徽章。语义色只用 emerald（成功）/ amber（进行中/
   警告）/ red（失败）/ slate（中性），单页强调色 ≤2 种。
   来源：shadcn/ui Badge。
   https://ui.shadcn.com/docs/components/base/badge
---------------------------------------------------------------- */

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

/* Quiet text on the paper ramp. The status dot carries the semantic colour;
   the label stays neutral so a row of badges does not turn into a rainbow. */
const TONE_STYLES: Record<StatusTone, string> = {
  success: "text-[var(--interve-success-text)]",
  warning: "text-[var(--interve-warning-text)]",
  danger: "text-[var(--interve-danger-text)]",
  info: "text-[var(--interve-brand-accent)]",
  neutral: "text-[var(--interve-text-secondary)]",
};

const TONE_DOTS: Record<StatusTone, string> = {
  success: "bg-[var(--interve-success-text)]",
  warning: "bg-[var(--interve-warning-text)]",
  danger: "bg-[var(--interve-danger-text)]",
  info: "bg-[var(--interve-brand-accent)]",
  neutral: "bg-[var(--interve-text-placeholder)]",
};

/** 原始状态字符串 → 语义 tone，覆盖面试/候选人/通用三类状态。 */
export function statusToneOf(status: string | null | undefined): StatusTone {
  const s = (status ?? "").toLowerCase().replace(/[\s-]+/g, "_");
  if (["completed", "complete", "ok", "success", "hired", "passed", "pass", "ready", "interview_ready", "strongly_prepared"].includes(s))
    return "success";
  if (["failed", "fail", "error", "rejected"].includes(s)) return "danger";
  if (["running", "in_progress", "active", "pending", "developing", "processing"].includes(s))
    return "warning";
  if (["screening", "technical", "onsite", "offer", "draft"].includes(s)) return "info";
  return "neutral";
}

/** 原始状态字符串 → 展示文案（下划线转空格）。 */
export function statusLabelOf(status: string | null | undefined, fallback = "Unknown"): string {
  if (!status) return fallback;
  return status.replace(/_/g, " ");
}

export interface StatusBadgeProps {
  status: string | null | undefined;
  /** 强制指定 tone（默认按 statusToneOf 推断） */
  tone?: StatusTone;
  label?: string;
  dot?: boolean;
  className?: string;
}

export function StatusBadge({ status, tone, label, dot = true, className }: StatusBadgeProps) {
  const resolvedTone = tone ?? statusToneOf(status);
  const text = label ?? statusLabelOf(status);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-normal",
        TONE_STYLES[resolvedTone],
        className
      )}
    >
      {dot && (
        <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", TONE_DOTS[resolvedTone])} />
      )}
      {text}
    </span>
  );
}
