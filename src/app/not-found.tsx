"use client";

import Link from "next/link";
import { ArrowLeft, House } from "@phosphor-icons/react";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[var(--interve-bg-primary)] px-4 text-center">
      <div className="max-w-md space-y-6">
        <p className="text-sm tabular-nums text-[var(--interve-text-secondary)]">404</p>
        <div className="space-y-2">
          <h1 className="text-2xl font-medium text-[var(--interve-text-title)]">页面不存在</h1>
          <p className="text-sm leading-6 text-[var(--interve-text-secondary)]">
            这个地址没有对应的页面，可能已经移动或从未存在
          </p>
        </div>
        <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
          <Link href="/dashboard" className={buttonVariants({ variant: "primary", className: "w-full gap-2 sm:w-auto" })}>
            <ArrowLeft className="h-4 w-4" /> 回到控制台
          </Link>
          <Link href="/" className={buttonVariants({ variant: "secondary", className: "w-full gap-2 sm:w-auto" })}>
            <House className="h-4 w-4" /> 首页
          </Link>
        </div>
      </div>
    </div>
  );
}
