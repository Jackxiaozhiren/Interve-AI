"use client";

import React, { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ArrowClockwise } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();

  useEffect(() => {
    console.error("Global application error:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--interve-bg-primary)] px-4 text-center">
      <h1 className="mb-2 text-2xl font-medium text-[var(--interve-text-title)]">出了点问题</h1>
      <p className="mb-8 max-w-md text-sm leading-6 text-[var(--interve-text-secondary)]">
        页面没能正常加载，请重试。如果持续出现，可以回到控制台继续练习
      </p>
      <div className="flex items-center gap-3">
        <Button onClick={reset} variant="primary" className="gap-2">
          <ArrowClockwise className="h-4 w-4" weight="regular" />
          重试
        </Button>
        <Button variant="secondary" onClick={() => router.push("/dashboard")}>
          回到控制台
        </Button>
      </div>
    </div>
  );
}
