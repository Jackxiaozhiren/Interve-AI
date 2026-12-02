import type { Metadata } from "next";
import Link from "next/link";
import { decodeScorecard, type ScorecardData } from "@/lib/scorecard";

export const metadata: Metadata = {
  title: "面试能力诊断卡",
  description: "一份匿名化的面试练习评分摘要。",
  robots: { index: false, follow: false },
};

function Invalid() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-bold text-slate-800">诊断卡链接无效</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          链接已损坏或被截断。请让分享者重新生成一条，或回到 Interve-AI 完成一次练习。
        </p>
        <Link href="/demo" className="mt-4 inline-block text-sm font-bold text-indigo-600 underline underline-offset-4">
          去体验免费 Demo
        </Link>
      </div>
    </main>
  );
}

function Bars({ data }: { data: ScorecardData }) {
  return (
    <ul className="space-y-4">
      {data.dimensions.map((dim) => (
        <li key={dim.id}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium text-slate-700">{dim.name}</span>
            <span className="text-sm font-bold tabular-nums text-slate-800">{dim.score100}<span className="text-xs text-slate-500">/100</span></span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-indigo-50">
            <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.max(2, dim.score100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function SharedScorecardPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = decodeScorecard(token);
  if (!data) return <Invalid />;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <article className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm" data-testid="shared-scorecard">
        <header className="bg-indigo-600 px-8 py-8 text-white">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-200">Interview Readiness Scorecard</p>
          <h1 className="mt-2 text-2xl font-bold">{data.trackZh}</h1>
          <p className="mt-1 text-sm text-indigo-100">{data.track}</p>
        </header>
        <div className="space-y-7 px-8 py-8">
          <div className="flex items-end gap-3">
            <span className="text-6xl font-black leading-none text-slate-900">{data.score}</span>
            <span className="pb-2 text-sm font-medium text-slate-500">/ 100</span>
            <span className="ml-auto rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">{data.readiness}</span>
          </div>
          <section>
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">能力维度</h2>
            <Bars data={data} />
          </section>
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="rounded-2xl bg-indigo-50/70 p-4">
              <h2 className="text-xs font-bold uppercase tracking-wide text-indigo-600">最亮眼证据</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{data.highlight || "暂无可引用证据。"}</p>
            </section>
            <section className="rounded-2xl bg-amber-50 p-4">
              <h2 className="text-xs font-bold uppercase tracking-wide text-amber-700">最致命失分点</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{data.risk || "待补充。"}</p>
            </section>
          </div>
          <footer className="border-t border-slate-100 pt-5 text-xs leading-relaxed text-slate-500">
            Evaluated by Interve-AI · Open-Source AI Interview Coach · 练习参考，非招聘结论。
            <Link href="/demo" className="mt-2 block font-bold text-indigo-600 underline underline-offset-4">免费体验 Demo →</Link>
          </footer>
        </div>
      </article>
    </main>
  );
}
