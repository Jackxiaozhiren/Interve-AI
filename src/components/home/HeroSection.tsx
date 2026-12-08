import React from "react";
import Link from "next/link";
import { InterveButton } from "@/components/interve-ui";
import { CASES } from "@/lib/case-bank";

/**
 * Asymmetric hero: the promise on the left, an evidence-shaped product preview
 * on the right. The headline says what the product does for whom; colour lives
 * in the preview's evidence markers, not in the chrome or the type.
 */
export function HeroSection() {
  return (
    <section id="home" className="grid w-full grid-cols-1 items-center gap-12 pt-8 lg:grid-cols-2 lg:gap-16">
      <div className="flex flex-col items-start text-left">
        <p className="mb-4 text-xs font-medium text-[var(--interve-text-secondary)]">
          中文技术面试练习
        </p>
        <h1 className="max-w-xl text-ui-3xl font-medium leading-[1.1] text-[var(--interve-text-title)] lg:text-ui-4xl">
          按目标岗位练一场，
          <br />
          拿到能照着改的复盘
        </h1>
        <p className="mt-5 max-w-lg text-base leading-7 text-[var(--interve-text-secondary)]">
          给正在准备面试的你。每场练习按目标岗位出题，结束后拿到逐条指着原话的复盘：哪一句站得住、缺了哪一块、下一句怎么说。
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link href="/setup">
            <InterveButton size="lg" variant="secondary">开始练一场</InterveButton>
          </Link>
          <Link href="#demo">
            <InterveButton size="lg" variant="text">看一段真实对话</InterveButton>
          </Link>
          <Link href="/demo" data-testid="hero-demo-cta">
            <InterveButton size="lg" variant="primary">Try Interactive Demo (No Sign-in)</InterveButton>
          </Link>
          <Link href="/cases" data-testid="hero-case-bank-cta">
            <InterveButton size="lg" variant="text">Case Bank {CASES.length} 道免费真题</InterveButton>
          </Link>
        </div>
        <p className="mt-4 text-xs text-[var(--interve-text-secondary)]">
          用 Google 或 GitHub 登录后开练，记录才会保存；不需要另设密码
        </p>
      </div>

      {/* Product preview: one evidence comparison, built in code. */}
      <div className="rounded-xl border border-[var(--interve-border)] bg-white p-5">
        <div className="mb-4 flex items-center justify-between border-b border-[var(--interve-divider)] pb-3">
          <span className="text-sm font-medium text-[var(--interve-text-title)]">复盘 · 第 2 轮</span>
          <span className="text-xs tabular-nums text-[var(--interve-text-secondary)]">01:24</span>
        </div>
        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-1 text-xs text-[var(--interve-text-secondary)]">你的原话</p>
            <p className="rounded-lg bg-[var(--interve-bg-secondary)] p-3 text-sm leading-6 text-[var(--interve-text-body)]">
              “我参与了购物车重构，性能提升了不少。”
            </p>
          </div>
          <div>
            <p className="mb-1 text-xs text-[var(--interve-text-secondary)]">面试官追问</p>
            <p className="text-sm leading-6 text-[var(--interve-text-body)]">
              这个数字是怎么测出来的？优化前后分别是多少？
            </p>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-[var(--interve-brand-accent)]">下一句这么说</p>
            <p className="rounded-lg border-l-2 border-[var(--interve-brand-accent)] bg-[var(--interve-bg-secondary)] p-3 text-sm leading-6 text-[var(--interve-text-body)]">
              “首页加载从 2.4 秒降到 1.1 秒，用 Lighthouse 在同样网络下各测了五次取中位数。”
            </p>
          </div>
        </div>
        <p className="mt-4 text-xs tabular-nums text-[var(--interve-text-secondary)]">出处 · R2 · 01:24</p>
      </div>
    </section>
  );
}
