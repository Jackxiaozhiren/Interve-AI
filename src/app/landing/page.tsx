// H1.1 Server-first: fully static route — no hooks/handlers. Interactive
// islands (InterveTopNav/NavLink/Button/MessageCard) are all "use client".
import React from "react";
import Link from "next/link";
import { InterveTopNav, InterveNavLink, InterveButton } from "@/components/interve-ui";
import { InterveMessageCard } from "@/components/interve-ui/chat";
import { EXTERNAL_LINKS } from "@/utils/constants";

export default function LandingPage() {
  return (
    <>
      {/* Top Navigation */}
      <InterveTopNav
        transparent
        logo={
          <Link href="/landing" className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--interve-brand-accent)]">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
              </svg>
            </div>
            <span className="text-base font-medium text-[var(--interve-text-title)]">Interve AI</span>
          </Link>
        }
        actions={
          <>
            <Link href="/login">
              <InterveButton variant="text" size="sm">登录</InterveButton>
            </Link>
            <Link href="/">
              <InterveButton variant="primary" size="sm" className="interve-shadow-sm">免费开始</InterveButton>
            </Link>
          </>
        }
      >
        {/* 定价 and 关于 were links to #pricing / #about, sections that exist on
            the `/` home page (components/home/*) but not on this route — two of
            the four primary nav items scrolled to nothing. This page's own
            sections are home / features / demo. */}
        <InterveNavLink href="#home" active>首页</InterveNavLink>
        <InterveNavLink href="#features">功能</InterveNavLink>
        <InterveNavLink href="#demo">演示</InterveNavLink>
      </InterveTopNav>

      <main className="pt-32 pb-16 px-6 lg:px-16 max-w-7xl mx-auto flex flex-col gap-32 responsive-container">
        
        {/* Hero Section */}
        <section id="home" className="grid w-full grid-cols-1 items-center gap-12 pt-8 lg:grid-cols-2 lg:gap-16">
          <div className="flex flex-col items-start text-left">
            <p className="mb-4 text-xs font-medium text-[var(--interve-text-secondary)]">中文技术面试练习</p>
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
                <InterveButton size="lg" variant="primary">开始练一场</InterveButton>
              </Link>
              <Link href="#demo">
                <InterveButton size="lg" variant="secondary">看一段真实对话</InterveButton>
              </Link>
              <Link href="/demo">
                <InterveButton size="lg" variant="primary">Try Interactive Demo (No Sign-in)</InterveButton>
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
                <p className="rounded-lg bg-[var(--interve-bg-secondary)] p-3 text-sm leading-6 text-[var(--interve-text-body)]">“我参与了购物车重构，性能提升了不少。”</p>
              </div>
              <div>
                <p className="mb-1 text-xs text-[var(--interve-text-secondary)]">面试官追问</p>
                <p className="text-sm leading-6 text-[var(--interve-text-body)]">这个数字是怎么测出来的？优化前后分别是多少？</p>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-[var(--interve-brand-accent)]">下一句这么说</p>
                <p className="rounded-lg border-l-2 border-[var(--interve-brand-accent)] bg-[var(--interve-bg-secondary)] p-3 text-sm leading-6 text-[var(--interve-text-body)]">“首页加载从 2.4 秒降到 1.1 秒，用 Lighthouse 在同样网络下各测了五次取中位数。”</p>
              </div>
            </div>
            <p className="mt-4 text-xs tabular-nums text-[var(--interve-text-secondary)]">出处 · R2 · 01:24</p>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="flex flex-col items-center gap-16">
          <div className="text-center">
            <h2 className="text-3xl font-semibold text-[var(--interve-text-title)] mb-4">核心优势</h2>
            <p className="text-[var(--interve-text-secondary)]">从开练到复盘，每一步都站在你这边</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
            {/* Feature 1 */}
            <div className="rounded-xl border border-[var(--interve-border)] bg-white p-6">
              <div className="mb-2 flex h-6 w-6 items-center justify-center text-[var(--interve-text-secondary)]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
              </div>
              <h3 className="text-base font-medium text-[var(--interve-text-title)]">追问跟着你的回答走</h3>
              <p className="text-ui-base text-[var(--interve-text-secondary)] leading-relaxed">
                从自我介绍到项目深挖，你提到一个数字，它就问这个数字怎么来的；你说「参与了」，它就问哪一部分是你做的。
              </p>
            </div>

            {/* Feature 2 */}
            <div className="rounded-xl border border-[var(--interve-border)] bg-white p-6">
              <div className="mb-2 flex h-6 w-6 items-center justify-center text-[var(--interve-text-secondary)]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
                </svg>
              </div>
              <h3 className="text-base font-medium text-[var(--interve-text-title)]">每个结论都有出处</h3>
              <p className="text-ui-base text-[var(--interve-text-secondary)] leading-relaxed">
                报告里的每条判断都指回你的原话，标出是第几轮说的，点一下就能跳回那句话。没有证据就不下结论。
              </p>
            </div>

            {/* Feature 3 */}
            <div className="rounded-xl border border-[var(--interve-border)] bg-white p-6">
              <div className="mb-2 flex h-6 w-6 items-center justify-center text-[var(--interve-text-secondary)]">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
                </svg>
              </div>
              <h3 className="text-base font-medium text-[var(--interve-text-title)]">练完知道下一步</h3>
              <p className="text-ui-base text-[var(--interve-text-secondary)] leading-relaxed">
                最弱的维度排在最前面，配一条能当天做完的动作——不是「多练习」，是「重录第 2 题，把结果量化成一个数字」。
              </p>
            </div>
          </div>
        </section>

        {/* Demo Section */}
        <section id="demo" className="w-full flex flex-col items-center gap-12">
          <div className="w-full max-w-4xl interve-glass rounded-2xl border border-white/50 interve-shadow-card overflow-hidden">
            <div className="bg-white/40 border-b border-white/30 px-4 py-3 flex items-center gap-2">
              <div className="flex gap-1.5">
                <div className="w-3 h-3 rounded-full bg-[#FF5F56]"></div>
                <div className="w-3 h-3 rounded-full bg-[#FFBD2E]"></div>
                <div className="w-3 h-3 rounded-full bg-[#27C93F]"></div>
              </div>
              <div className="mx-auto text-xs font-medium text-[var(--interve-text-secondary)]">AI 模拟面试演示</div>
            </div>
            <div className="p-6 md:p-8 flex flex-col gap-6 bg-white/30 backdrop-blur-md">
              <InterveMessageCard
                sender="assistant"
                content="你好！我是今天的AI面试官。我们注意到你在简历中提到了丰富的 React 开发经验。能谈谈你在最近的项目中是如何处理复杂状态管理的吗？"
                timestamp="10:00"
              />
              <InterveMessageCard
                sender="user"
                content="你好！在最近的电商项目中，由于涉及到购物车、用户偏好和复杂的过滤条件，我们从 Redux 迁移到了 Zustand 结合 React Query 的方案。这大大减少了样板代码，并且..."
                timestamp="10:01"
              />
              <InterveMessageCard
                sender="assistant"
                content="很好的选择。React Query 处理了服务端状态，而 Zustand 管理了客户端状态。那么在迁移过程中，你们遇到了哪些性能挑战？是如何解决不必要重渲染的问题的？"
                timestamp="10:01"
              />
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="w-full">
          <div className="rounded-xl border border-[var(--interve-border)] bg-white p-10">
            <div className="flex flex-col items-start gap-5">
              <h2 className="text-2xl font-medium leading-snug text-[var(--interve-text-title)] lg:text-3xl">
                用一场练习，换一份能照着改的复盘
              </h2>
              <p className="max-w-xl text-sm leading-6 text-[var(--interve-text-secondary)]">
                按目标岗位练一场中文面试，拿到逐条指着原话的报告：哪些回答站得住、缺了哪一块、下一句该怎么说。所有记录随时可以导出或删除。
              </p>
              <Link href="/">
                <InterveButton size="lg" variant="primary">免费创建账户</InterveButton>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--interve-divider)] bg-white/50 backdrop-blur-sm mt-auto">
        <div className="max-w-7xl mx-auto px-6 lg:px-16 py-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-12">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-2 mb-2">
                <div className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--interve-brand-accent)]">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
                  </svg>
                </div>
                <span className="text-base font-medium text-[var(--interve-text-title)]">Interve AI</span>
              </div>
              <p className="text-sm text-[var(--interve-text-secondary)]">
                智能、自然、专业的下一代 AI 面试平台。
              </p>
            </div>
            
            {/* Every entry here has a destination that exists on this route. The
                nine that used to sit at href="#" (定价方案 / 企业版 / 更新日志 /
                帮助中心 / 开发者 API / 博客 / 面试题库 / 联系我们 / and the X
                handle) were removed rather than left pointing at nothing: a
                footer that advertises pages which do not exist reads as a
                template, and 面试题库 in particular is a real page but behind the
                login guard, so linking it publicly promised a browse you cannot
                start. tests/unit/anchor-integrity.test.ts keeps this column
                honest. */}
            <div className="flex flex-col gap-3">
                <h3 className="font-semibold text-ui-base text-[var(--interve-text-title)] mb-1">产品</h3>
              <a href="#features" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">核心功能</a>
              <a href="#demo" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">界面演示</a>
              <Link href="/signup" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">免费开始</Link>
            </div>

            <div className="flex flex-col gap-3">
                <h3 className="font-semibold text-ui-base text-[var(--interve-text-title)] mb-1">资源</h3>
              <a href={EXTERNAL_LINKS.repository} className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">源码仓库</a>
              <a href={EXTERNAL_LINKS.issues} className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">问题反馈</a>
            </div>

            <div className="flex flex-col gap-3">
                <h3 className="font-semibold text-ui-base text-[var(--interve-text-title)] mb-1">法律</h3>
              <Link href="/privacy" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">隐私政策</Link>
              <Link href="/terms" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">服务条款</Link>
              <a href={EXTERNAL_LINKS.issues} className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">联系我们</a>
            </div>
          </div>
          
          <div className="pt-8 border-t border-[var(--interve-divider)] flex flex-col md:flex-row justify-between items-center gap-4">
            <p className="text-sm text-[var(--interve-text-secondary)]">
              © {new Date().getFullYear()} Interve AI. 保留所有权利。
            </p>
            <div className="flex gap-4">
              {/* The X/Twitter icon was here with href="#" and no account behind
                  it. Removed rather than pointed at a handle nobody owns; add it
                  back with a real URL. */}
              <a href={EXTERNAL_LINKS.repository} aria-label="GitHub 仓库" target="_blank" rel="noopener noreferrer" className="text-[var(--interve-text-placeholder)] hover:text-[var(--interve-text-title)] transition-colors">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"></path></svg>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}
