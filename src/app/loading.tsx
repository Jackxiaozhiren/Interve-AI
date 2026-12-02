"use client";

export default function Loading() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--interve-bg-primary)]">
      <div className="flex flex-col items-center gap-4">
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--interve-brand-accent)]">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
          </svg>
        </div>
        <p className="text-sm text-[var(--interve-text-secondary)]">正在加载</p>
      </div>
    </div>
  );
}
