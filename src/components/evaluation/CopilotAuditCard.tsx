/**
 * The debrief side of Agentic mode: what the assistant said, what the candidate
 * did with it, and the measured signals the evaluator was given.
 *
 * It is a record, not a verdict. The score lives in the
 * `ai_collaboration_and_audit` dimension, which is rendered with every other
 * dimension; duplicating a score here would give one number two sources.
 */
import React from "react";
import { Robot, CheckCircle, WarningCircle, PencilSimple, Play } from "@phosphor-icons/react";
import type { Interview } from "@/lib/db";
import type { EvaluationV2 } from "@/ai/evaluation-contract";

interface CopilotAuditCardProps {
  entries: NonNullable<Interview["copilotAudit"]>;
  audit?: EvaluationV2["copilot_audit"];
}

export function CopilotAuditCard({ entries, audit }: CopilotAuditCardProps) {
  const measured = audit ?? null;
  return (
    <section
      className="rounded-3xl border border-white bg-white/70 p-8 backdrop-blur-xl interve-shadow-card"
      data-testid="copilot-audit-card"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-xl border border-sky-100 bg-sky-50 p-2">
          <Robot className="h-5 w-5 text-sky-600" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-800">AI 协作与审计 · 助手交互记录</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">
            这是本场 AI 协作模式的完整交互记录。助手是受控模拟器，答案可能包含刻意注入的缺陷；
            评分见「AI 协作与审计」维度，这里只陈列事实。
          </p>
        </div>
      </div>

      {measured && (
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          <Chip label="助手回合" value={measured.turns} />
          <Chip label="插入编辑器" value={measured.inserts} />
          <Chip label="插入后真实运行" value={measured.inserts_then_ran} />
          <Chip label="插入后自行修改" value={measured.inserts_then_edited} />
          <Chip label="验证笔记" value={measured.verified_notes} />
          <Chip
            label="原文照搬"
            value={measured.copied_verbatim ? "是" : "否"}
            tone={measured.copied_verbatim ? "warn" : "ok"}
          />
          <Chip
            label="缺陷已修正"
            value={measured.process_only ? "本 Case 无陷阱" : measured.trap_identified ? "是" : "否"}
            tone={measured.process_only ? "neutral" : measured.trap_identified ? "ok" : "warn"}
          />
        </div>
      )}

      {entries.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
          本场没有向 Copilot 提问。若你独立完成了全部工作，这一维度会按「不依赖助手且能自证」评价，而不是因为没用助手扣分。
        </p>
      ) : (
        <ol className="mt-5 space-y-4">
          {entries.map((entry, index) => (
            <li key={entry.id} className="rounded-2xl border border-slate-100 bg-white p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">第 {index + 1} 轮</p>
              <p className="mt-1 text-sm font-medium text-slate-800">
                <span className="text-slate-500">你问：</span>
                {entry.prompt}
              </p>
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                {entry.reply}
              </pre>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  {entry.insertedIntoEditor ? (
                    <CheckCircle className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <WarningCircle className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  )}
                  插入编辑器：{entry.insertedIntoEditor ? "是" : "否"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Play className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                  插入后运行：{entry.ranAfterInsert ? "是" : "否"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <PencilSimple className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                  自行修改：{entry.editedAfterInsert ? "是" : "否"}
                </span>
              </div>
              {entry.note && (
                <p className="mt-2 rounded-xl bg-amber-50 p-2 text-xs leading-relaxed text-amber-800">
                  你的验证笔记：{entry.note}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Chip({ label, value, tone = "neutral" }: { label: string; value: string | number; tone?: "ok" | "warn" | "neutral" }) {
  const styles =
    tone === "ok"
      ? "bg-emerald-50 text-emerald-700 border-emerald-100"
      : tone === "warn"
        ? "bg-amber-50 text-amber-700 border-amber-100"
        : "bg-slate-50 text-slate-600 border-slate-200";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${styles}`}>
      <span className="opacity-70">{label}</span>
      <span className="font-bold">{value}</span>
    </span>
  );
}
