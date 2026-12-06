"use client";

/**
 * Public, keyless, zero-LLM interview sandbox.
 *
 * A visitor picks a benchmark case, reads real sample tables, writes SQL or a
 * structured Python answer in Monaco, sketches a system in tldraw, answers a
 * scripted follow-up, and receives the SAME Rubric V2 evidence view the signed-
 * in product shows. Nothing is fetched, persisted or sent to a model.
 */
import { Suspense, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { INTERVIEW_TRACKS, type InterviewTrack } from "@/ai/interview/types";
import { caseBySlug, primaryCaseForTrack } from "@/lib/case-bank";
import { DataContextDrawer } from "@/components/interview/DataContextDrawer";
import { validateCode, type CodeValidation } from "@/lib/code-check/validator";
import { useSandboxRun } from "@/hooks/useSandboxRun";
import { SandboxResultPanel } from "@/components/interview/SandboxResultPanel";
import { buildDemoEvaluation } from "@/lib/demo-eval";
import { toEvaluationViewFromEvaluation, type EvaluationView } from "@/lib/eval-compat";
import { ReadinessBadge, ReadinessDisclaimer, DimensionsSection } from "@/components/patterns/EvaluationView";
import { StaffRewriteSection } from "@/components/patterns/StaffRewriteSection";
import { ScorecardActions } from "@/components/evaluation/ScorecardActions";
import { BetaFeedbackBar } from "@/components/evaluation/BetaFeedbackBar";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <div className="h-[260px] animate-pulse rounded-xl bg-slate-100" />,
});
const DemoWhiteboard = dynamic(() => import("@/components/demo/DemoWhiteboard"), {
  ssr: false,
  loading: () => <div className="h-[420px] animate-pulse rounded-xl bg-slate-100" />,
});

function DemoContent() {
  // /cases/[slug] hands off with ?caseId=. Reading the URL through the
  // framework hook keeps the initial render consistent on both sides of the
  // hydration boundary; no effect-driven state reset is needed.
  const searchParams = useSearchParams();
  const requestedCase = searchParams?.get("caseId");
  const initialCase = requestedCase ? caseBySlug(requestedCase) : undefined;
  const [trackId, setTrackId] = useState<InterviewTrack["id"]>(initialCase?.track ?? "ds-strategy");
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(initialCase?.slug ?? null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [dataOpen, setDataOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [boardSummary, setBoardSummary] = useState("");
  const [codeById, setCodeById] = useState<Record<string, string>>({});
  const [validation, setValidation] = useState<CodeValidation | null>(null);
  const [view, setView] = useState<EvaluationView | null>(null);
  const sandbox = useSandboxRun();

  const caseItem = useMemo(
    () => (selectedCaseId ? caseBySlug(selectedCaseId) ?? primaryCaseForTrack(trackId) : primaryCaseForTrack(trackId)),
    [trackId, selectedCaseId]
  );
  const track = INTERVIEW_TRACKS.find((t) => t.id === trackId) ?? INTERVIEW_TRACKS[0];
  const challenge = caseItem.codeChallenge;
  const code = codeById[caseItem.slug] ?? challenge?.starter ?? "";
  const questions = caseItem.questions.map((q) => q.prompt);
  const question = questions[questionIndex] ?? questions[0];

  const chooseTrack = (id: InterviewTrack["id"]) => {
    setTrackId(id);
    setSelectedCaseId(null);
    setQuestionIndex(0);
    setAnswer("");
    setValidation(null);
    setBoardSummary("");
    setBoardOpen(false);
    setDataOpen(false);
    setView(null);
  };

  const runValidation = () => {
    setValidation(validateCode(code, challenge, caseItem.tables ?? []));
  };

  /**
   * Progressive enhancement, not a replacement: the instant local validator
   * keeps the keyless promise (no download, no network), and this button opts
   * into the real engine — DuckDB for SQL, Pyodide for Python — inside a Worker
   * in this tab. Whatever it measures becomes the evidence the debrief cites.
   */
  const runRealEngine = async () => {
    const outcome = await sandbox.execute(code, challenge, caseItem.tables ?? []);
    if (outcome) setValidation(outcome.validation);
  };

  const generate = () => {
    const evaluation = buildDemoEvaluation({
      trackId,
      caseItem,
      question,
      answer,
      code,
      validation: validation ?? validateCode(code, challenge, caseItem.tables ?? []),
      whiteboardSummary: boardSummary,
    });
    setView(toEvaluationViewFromEvaluation(evaluation));
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-8 px-6 py-14">
      <header className="flex flex-col gap-3">
        <p className="text-ui-sm text-[var(--interve-text-secondary)]">免登录 · 免绑卡 · 零模型调用 · 15 秒看懂完整价值</p>
        <h1 className="text-ui-3xl font-medium text-[var(--interve-text-title)]">Interactive Demo：数据表 + 代码 + 白板 + 证据级复盘</h1>
        {selectedCaseId && (
          <p data-testid="demo-case-label" className="text-ui-sm text-sky-700">Case: {caseItem.title}</p>
        )}
        <p className="max-w-3xl text-ui-base leading-relaxed text-[var(--interve-text-secondary)]">
          选择一道北美大厂真实风格 Case。所有输入只留在当前页面，复盘由本地确定规则生成并走正式的 Rubric V2 契约；
          这段代码不会调用 LLM、语音 API 或任何服务端接口。
        </p>
      </header>

      <section aria-label="选择赛道" className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {INTERVIEW_TRACKS.map((t) => (
          <Button
            key={t.id}
            type="button"
            variant={trackId === t.id ? "primary" : "outline"}
            aria-pressed={trackId === t.id}
            onClick={() => chooseTrack(t.id)}
            className="h-auto min-h-16 flex-col items-start gap-1 whitespace-normal p-4 text-left"
          >
            <span className="block text-ui-base font-medium">{t.nameZh}</span>
            <span className="block text-ui-xs opacity-80">{t.name}</span>
          </Button>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-ui-xs uppercase tracking-wider text-indigo-600">{track.nameZh} · Benchmark Case</p>
            <h2 className="mt-2 text-ui-xl font-medium text-slate-900">{caseItem.title}</h2>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-500">DEMO MODE</span>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-600">{caseItem.context.situation}</p>
        <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm leading-relaxed text-amber-800">
          业务陷阱：{caseItem.context.trap}
        </p>
      </section>

      <DataContextDrawer caseItem={caseItem} open={dataOpen} onToggle={() => setDataOpen((v) => !v)} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <p className="text-ui-xs uppercase tracking-wider text-slate-500">Scripted interviewer · 追问 {questionIndex + 1}/{questions.length}</p>
          <h3 className="mt-3 text-base font-medium leading-relaxed text-slate-900">{question}</h3>
          <label className="mt-5 block text-ui-sm font-medium text-slate-700" htmlFor="demo-answer">你的回答</label>
          <textarea
            id="demo-answer"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={5}
            maxLength={1200}
            placeholder="先说结论，再给一个能被引用的数字或动作…"
            className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-3 text-ui-base text-slate-800 outline-none focus:border-indigo-500"
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="button" variant="outline" onClick={() => setQuestionIndex((i) => (i + 1) % questions.length)}>
              下一条追问
            </Button>
            <Button type="button" variant="primary" onClick={generate} data-testid="demo-generate">
              生成证据级复盘
            </Button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-ui-xs uppercase tracking-wider text-slate-500">Monaco · 本地运行校验</p>
              <h3 className="mt-1 text-base font-medium text-slate-900">
                {challenge?.language === "sql" ? "SQL 口径校验" : "结构化静态校验"}
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={runValidation} data-testid="demo-validate">
                运行校验
              </Button>
              {challenge && (challenge.language === "sql" || challenge.language === "python") && (
                <Button
                  type="button"
                  variant="primary"
                  onClick={runRealEngine}
                  disabled={sandbox.running}
                  data-testid="demo-run-engine"
                >
                  {sandbox.running ? "执行中…" : "真实执行"}
                </Button>
              )}
            </div>
          </div>
          {challenge && (
            <p className="mt-3 text-sm leading-relaxed text-slate-600">{challenge.prompt}</p>
          )}
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
            <MonacoEditor
              height="260px"
              language={challenge?.language === "sql" ? "sql" : "python"}
              theme="vs"
              value={code}
              onChange={(value) => setCodeById((prev) => ({ ...prev, [caseItem.slug]: value ?? "" }))}
              options={{ minimap: { enabled: false }, fontSize: 13, scrollBeyondLastLine: false }}
            />
          </div>
          {validation && (
            <div className="mt-3 space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-3" data-testid="demo-validation-result">
              <p className={`text-xs font-bold ${validation.ok ? "text-emerald-700" : "text-amber-700"}`}>
                {validation.ok ? "校验通过" : "校验未通过"} ·{" "}
                {validation.result?.engine === "duckdb-wasm"
                  ? "DuckDB-Wasm 真实执行"
                  : validation.result?.engine === "pyodide-wasm"
                    ? "Pyodide 真实执行"
                    : validation.mode === "sql"
                      ? "浏览器 SELECT 子集"
                      : "结构化断言"}
              </p>
              {validation.error && <p className="text-xs text-rose-700">{validation.error}</p>}
              {validation.checks.map((c) => (
                <p key={c.id} className="text-xs text-slate-600">· {c.label}：{c.passed ? "通过" : c.detail}</p>
              ))}
              {validation.result && (
                <pre className="overflow-x-auto rounded bg-white p-2 text-xs text-slate-600">
                  {JSON.stringify(validation.result.rows.slice(0, 8))}
                </pre>
              )}
            </div>
          )}
          <SandboxResultPanel
            run={sandbox.run}
            running={sandbox.running}
            progress={sandbox.progress}
            testId="demo-sandbox-result"
            footnote="真实执行完全发生在这个标签页的 Web Worker 里：引擎按需从 CDN 加载，代码与数据都不离开浏览器；超时会强制终止 Worker。"
          />
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-ui-xs uppercase tracking-wider text-slate-500">tldraw · 白板节点摘要</p>
            <h3 className="mt-1 text-base font-medium text-slate-900">把你的实验设计或架构画出来</h3>
          </div>
          <Button type="button" variant="outline" onClick={() => setBoardOpen((v) => !v)}>
            {boardOpen ? "收起白板" : "打开白板"}
          </Button>
        </div>
        {boardOpen && (
          <div className="mt-4">
            <DemoWhiteboard onSummary={setBoardSummary} />
            <p className="mt-2 text-xs text-slate-500" data-testid="demo-board-summary">
              {boardSummary.trim() ? `已捕获节点摘要：${boardSummary.slice(0, 180)}` : "在白板上添加节点后，摘要会自动出现在这里。"}
            </p>
          </div>
        )}
      </section>

      {view && (
        <section className="space-y-6" data-testid="demo-evaluation">
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">Rubric V2 · Demo 模式评估</p>
                <p className="mt-1 text-sm text-slate-600">本结果只引用你本轮输入与本题样本数据，不代表正式评分。</p>
              </div>
              <ReadinessBadge view={view} />
            </div>
            <ReadinessDisclaimer />
          </div>
          <div className="rounded-2xl border border-slate-100 bg-white/70 p-6">
            <DimensionsSection view={view} />
          </div>
          <div className="rounded-2xl border border-slate-100 bg-white/70 p-6">
            <StaffRewriteSection view={view} />
          </div>
          <ScorecardActions view={view} trackLabel={trackId} demo />
        </section>
      )}

      <BetaFeedbackBar surface="demo" />

      <footer className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-6 text-ui-sm text-slate-500">
        <Link href="/setup" className="font-bold text-indigo-600 underline underline-offset-4">
          登录解锁完整版（语音 / 多轮 / 保存）
        </Link>
        <Link href="/setup" className="underline underline-offset-4">
          切换 BYOK / 本地模型模式
        </Link>
        <Link href="/landing" className="underline underline-offset-4">了解产品</Link>
      </footer>
    </main>
  );
}

export default function DemoPage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-screen max-w-6xl px-6 py-14 text-ui-sm text-slate-600">Loading demo…</main>}>
      <DemoContent />
    </Suspense>
  );
}
