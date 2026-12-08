import React from "react";
import Link from "next/link";
import { EXTERNAL_LINKS } from "@/utils/constants";

export function Footer() {
  return (
    <footer className="border-t border-[var(--interve-divider)] bg-white/50 backdrop-blur-sm mt-auto">
      <div className="max-w-7xl mx-auto px-6 lg:px-16 py-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-12">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-5 h-5 rounded bg-[var(--interve-brand-accent)] flex items-center justify-center">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
                </svg>
              </div>
              <span className="font-semibold text-ui-lg text-[var(--interve-text-title)]">Interve AI</span>
            </div>
            <p className="text-sm leading-6 text-[var(--interve-text-secondary)]">
              按目标岗位练习中文技术面试，拿到带原话证据的复盘
            </p>
          </div>
          
          <div className="flex flex-col gap-3">
            <h3 className="font-semibold text-ui-base text-[var(--interve-text-title)] mb-1">产品</h3>
            {/* 面试题库 appeared in both columns; it stays under 资源. */}
            <Link href="/setup" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">开始面试</Link>
            <Link href="/dashboard" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">控制台</Link>
            {/* S3: 招聘方界面此前无任何主入口。该路由是带虚构候选人的界面演示，
                不是可售卖的企业版，因此入口如实标注为「演示」。 */}
            <Link href="/recruiter" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">招聘方演示</Link>
            {/* 企业版 used to link /recruiter. That route is an interface demo
                with fabricated candidates and KPIs, so labelling it "Enterprise"
                sold a product tier that does not exist. */}
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="font-semibold text-ui-base text-[var(--interve-text-title)] mb-1">资源</h3>
            <Link href="/landing" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">产品介绍</Link>
            {/* "API 状态" linked /api/session, a machine endpoint that answers 401
                to a signed-out visitor — not a resource page. */}
            <Link href="/chat" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">AI 对话</Link>
            <Link href="/practice" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">面试题库</Link>
            <Link href="/benchmarks" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">Agentic 陷阱榜</Link>
            <Link href="/pricing" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">订阅方案</Link>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="font-semibold text-ui-base text-[var(--interve-text-title)] mb-1">法律</h3>
            <Link href="/privacy" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">隐私政策</Link>
            <Link href="/terms" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">服务条款</Link>
            <Link href="/dashboard/settings" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">设置</Link>
            <Link href="/login" className="text-sm text-[var(--interve-text-secondary)] hover:text-[var(--interve-brand-accent)] transition-colors">登录</Link>
          </div>
        </div>
        
        <div className="pt-8 border-t border-[var(--interve-divider)] flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-sm text-[var(--interve-text-secondary)]">
            © {new Date().getFullYear()} Interve AI. 保留所有权利。
          </p>
          <div className="flex gap-4">
            {/* No X/Twitter icon: there is no account to point at. The GitHub
                mark used to be href="#" and now resolves to the repository. */}
            <a href={EXTERNAL_LINKS.repository} aria-label="GitHub 仓库" target="_blank" rel="noopener noreferrer" className="text-[var(--interve-text-placeholder)] hover:text-[var(--interve-text-title)] transition-colors">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"></path></svg>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
