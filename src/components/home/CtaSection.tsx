import React from "react";
import Link from "next/link";
import { InterveButton } from "@/components/interve-ui";

export function CtaSection() {
  return (
    <section className="w-full">
      <div className="rounded-xl border border-[var(--interve-border)] bg-white p-10">
        <div className="flex flex-col items-start gap-5">
          <h2 className="text-2xl font-medium leading-snug text-[var(--interve-text-title)] lg:text-3xl">
            用一场练习，换一份能照着改的复盘
          </h2>
          <p className="max-w-xl text-sm leading-6 text-[var(--interve-text-secondary)]">
            按目标岗位练一场中文面试，拿到逐条指着原话的报告：哪些回答站得住、缺了哪一块、下一句该怎么说。所有记录随时可以导出或删除。
          </p>
          <Link href="/signup">
            <InterveButton size="lg" variant="primary">免费创建账户</InterveButton>
          </Link>
        </div>
      </div>
    </section>
  );
}
