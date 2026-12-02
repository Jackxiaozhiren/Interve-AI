/**
 * Rubric evidence for the browser-only code check.
 *
 * Rendered only for cases that actually shipped a `codeChallenge`, so a pure
 * concept or whiteboard report has no empty box where a check used to be.
 */
import { CheckCircle, XCircle, Code } from "@phosphor-icons/react";
import type { StoredCodeValidation } from "@/lib/code-check/types";

interface Props {
  evidence: StoredCodeValidation;
}

export function CodeValidationEvidenceCard({ evidence }: Props) {
  const { validation } = evidence;
  const passed = validation.checks.filter((check) => check.passed).length;

  return (
    <section
      className="rounded-2xl border border-slate-100 bg-white/70 p-6"
      data-testid="code-validation-evidence"
      aria-label="代码校验通过情况"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl">
            <Code className="w-5 h-5" weight="fill" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-800">代码校验通过情况</h2>
            <p className="text-ui-sm text-slate-500">
              本地只读校验摘要 · {validation.mode === "sql" ? "浏览器 SELECT 子集" : "结构化断言"}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-ui-xs font-bold ${
            validation.ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
          }`}
        >
          {validation.ok ? <CheckCircle weight="fill" /> : <XCircle weight="fill" />}
          {validation.ok ? "已通过" : "未通过"}
        </span>
      </div>

      <p className="mt-4 text-ui-sm text-slate-600">
        通过断言 {passed} / {validation.checks.length}，作为评分证据随对话记录一并提交。
      </p>

      <ul className="mt-3 space-y-2">
        {validation.checks.map((check) => (
          <li
            key={check.id}
            className={`flex items-start gap-2 rounded-xl px-3 py-2 text-ui-sm ${
              check.passed ? "bg-emerald-50/60 text-emerald-800" : "bg-amber-50/60 text-amber-800"
            }`}
          >
            {check.passed ? <CheckCircle className="mt-0.5 shrink-0" /> : <XCircle className="mt-0.5 shrink-0" />}
            <span>
              <span className="font-bold">{check.label}</span>
              {!check.passed && check.detail ? ` · ${check.detail}` : ""}
            </span>
          </li>
        ))}
      </ul>

      {validation.error && (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-ui-sm text-rose-700">{validation.error}</p>
      )}

      {validation.result && (
        <div className="mt-3 overflow-x-auto rounded-xl bg-slate-50 p-3">
          <p className="text-ui-xs font-bold text-slate-500">样本查询结果</p>
          <pre className="mt-1 text-ui-xs text-slate-600">
            {JSON.stringify(validation.result.rows.slice(0, 8))}
          </pre>
        </div>
      )}
    </section>
  );
}
