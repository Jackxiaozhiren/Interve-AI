/**
 * Debrief upgrade: show the candidate's own weak evidence next to what a
 * North-American Senior/Staff interviewer would accept, then the follow-ups
 * that usually come next. Optional contract fields are backfilled by a clearly
 * labelled deterministic coach template so older evaluations still get value.
 */
import { useState } from "react";
import { ArrowRight, Quotes } from "@phosphor-icons/react";
import type { EvaluationView } from "@/lib/eval-compat";

interface RewriteCard {
  dimensionName: string;
  weakEvidence: string;
  staffAnswer: string;
  staffAnswerZh?: string;
  followups: { question: string; questionZh?: string; why?: string }[];
  generated: boolean;
}

function fallbackCards(view: EvaluationView): RewriteCard[] {
  return [...view.dimensions]
    .sort((a, b) => a.score100 - b.score100)
    .slice(0, 2)
    .map((dim) => ({
      dimensionName: dim.name,
      weakEvidence: (dim.evidenceQuotes ?? dim.evidence)[0] ?? "本维度没有可引用的原话。",
      staffAnswer: `Start with the decision and its measurement window, then give the baseline and the post-change number, name the trade-off, and close with what would falsify your conclusion. Drill: ${dim.improvement}`,
      staffAnswerZh: `先说结论与测量窗口，再给基线和变化后的数字，点明取舍，最后补一句什么结果会推翻你的判断。练习：${dim.improvement}`,
      followups: [
        { question: "Which number would make you change your mind?", questionZh: "哪个数字会让你改变判断？", why: "Probes falsifiability." },
        { question: "What did you deliberately leave out of this metric?", questionZh: "这个指标里你刻意排除了什么？", why: "Probes metric design." },
      ],
      generated: true,
    }));
}

export function StaffRewriteSection({ view }: { view: EvaluationView }) {
  const [lang, setLang] = useState<"en" | "zh">("zh");
  if (view.dimensions.length === 0) return null;

  const rewrites = view.staffRewrites ?? [];
  const fromContract = rewrites.length > 0;
  const cards: RewriteCard[] = fromContract
    ? rewrites.map((rw) => ({
        dimensionName: view.dimensions.find((d) => d.id === rw.dimensionId)?.name ?? rw.dimensionId,
        weakEvidence: rw.weakEvidence,
        staffAnswer: rw.staffAnswer,
        staffAnswerZh: rw.staffAnswerZh,
        followups: rw.followups,
        generated: false,
      }))
    : fallbackCards(view);
  const killer = view.killerFollowups ?? [];

  return (
    <section className="space-y-5" data-testid="staff-rewrite-section" aria-label="Staff 级标杆重写对照">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-800">Staff 级标杆重写对照</h3>
          <p className="text-xs text-slate-500 mt-1">
            左：你的原话证据 · 右：Senior/Staff 面试官期待的回答结构
            {!fromContract && " · 当前为教练模板（旧评估未生成专属版本）"}
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label="对照语言">
          {(["zh", "en"] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              aria-pressed={lang === code}
              className={`min-h-9 rounded-md px-3 text-xs font-bold transition-colors ${lang === code ? "bg-indigo-600 text-white" : "text-slate-500 hover:text-slate-800"}`}
            >
              {code === "zh" ? "中" : "EN"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {cards.map((card, index) => (
          <article key={`${card.dimensionName}-${index}`} className="rounded-2xl border border-slate-100 bg-white/70 p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-800">{card.dimensionName}</h4>
              {card.generated && (
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-500">COACH TEMPLATE</span>
              )}
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Your evidence</p>
              <p className="flex gap-1.5 text-sm italic leading-relaxed text-slate-600">
                <Quotes className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" aria-hidden="true" />
                {card.weakEvidence}
              </p>
            </div>
            <div className="my-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-indigo-500">
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /> Staff-level rewrite
            </div>
            <p className="rounded-xl border-l-2 border-indigo-400 bg-indigo-50/60 p-3 text-sm leading-relaxed text-slate-800">
              {lang === "zh" ? (card.staffAnswerZh ?? card.staffAnswer) : card.staffAnswer}
            </p>
            {card.followups.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Next interviewer follow-ups</p>
                <ul className="space-y-1.5">
                  {card.followups.map((f, i) => (
                    <li key={i} className="text-sm leading-relaxed text-slate-700">
                      <span className="font-bold text-amber-600">Q{i + 1}.</span>{" "}
                      {lang === "zh" ? (f.questionZh ?? f.question) : f.question}
                      {f.why && <span className="block text-xs text-slate-500">Probes: {f.why}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        ))}
      </div>

      {killer.length > 0 && (
        <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-5">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-amber-700">Killer follow-ups across dimensions</p>
          <ul className="space-y-2">
            {killer.map((f, i) => (
              <li key={i} className="text-sm text-slate-700">
                <span className="font-bold text-amber-700">Q{i + 1}.</span>{" "}
                {lang === "zh" ? (f.questionZh ?? f.question) : f.question}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
