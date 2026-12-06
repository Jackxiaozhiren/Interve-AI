/**
 * The shared "what actually ran" panel for the demo and the interview room.
 *
 * Everything shown here is a measurement or a refusal: the engine that executed
 * the buffer, its wall-clock time, the assertion outcomes, the real result grid.
 * Nothing is estimated, and when the engine is unavailable the panel says so
 * instead of pretending a regex pass is an execution pass.
 */
import React from "react";
import { CheckCircle, WarningCircle, Table, TerminalWindow, Timer } from "@phosphor-icons/react";
import { SANDBOX_TIMEOUT_MS, type SandboxProgress } from "@/lib/sandbox/protocol";
import { ENGINE_LABEL } from "@/lib/sandbox/labels";
import type { ChallengeRun } from "@/lib/sandbox/run";

const TIMEOUT_SECONDS = SANDBOX_TIMEOUT_MS / 1000;

interface SandboxResultPanelProps {
  run: ChallengeRun | null;
  running: boolean;
  progress: SandboxProgress | null;
  /** Rendered under the header; used by the room to say the run is evidence. */
  footnote?: string;
  testId?: string;
}

export function SandboxResultPanel({ run, running, progress, footnote, testId }: SandboxResultPanelProps) {
  if (!running && !run) return null;

  const engine = run ? ENGINE_LABEL[run.engine] : null;
  const table = run?.validation.result;
  const grid = table?.rows.slice(0, 10) ?? [];

  return (
    <section
      className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-xs"
      aria-live="polite"
      data-testid={testId ?? "sandbox-result"}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-bold text-slate-600">
          <TerminalWindow className="h-3.5 w-3.5" aria-hidden="true" />
          {running ? "执行中" : engine}
        </span>
        {run?.realExecution && !running && (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">浏览器内真实执行</span>
        )}
        {run?.unavailable && !running && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 font-bold text-amber-700">
            引擎不可用 · 已回退轻量校验
          </span>
        )}
        {typeof run?.durationMs === "number" && !running && (
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            {run.durationMs} ms
          </span>
        )}
      </div>

      {running && (
        <div className="mt-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-sky-500 transition-all"
              style={{ width: progress ? "70%" : "25%" }}
            />
          </div>
          <p className="mt-1 text-slate-500">
            {progress?.message ?? "正在启动隔离执行环境…"}（超过 {TIMEOUT_SECONDS} 秒将强制终止）
          </p>
        </div>
      )}

      {!running && run && (
        <>
          <p className={`mt-2 font-bold ${run.validation.ok ? "text-emerald-700" : "text-amber-700"}`}>
            {run.validation.ok ? "断言全部通过" : "断言未全部通过"}
            {run.timedOut ? ` · 已超时（>${TIMEOUT_SECONDS}s）强制终止` : ""}
          </p>
          {run.validation.error && <p className="mt-1 text-rose-700">{run.validation.error}</p>}
          {run.detail && !run.validation.error && (
            <p className="mt-1 truncate text-slate-500" title={run.detail}>{run.detail}</p>
          )}

          <ul className="mt-2 space-y-1">
            {run.validation.checks.map((check) => (
              <li key={check.id} className="flex items-start gap-1.5 text-slate-600">
                {check.passed ? (
                  <CheckCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : (
                  <WarningCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                )}
                <span>
                  <span className="font-semibold">{check.label}</span>
                  {check.passed ? "：通过" : `：${check.detail}`}
                </span>
              </li>
            ))}
          </ul>

          {run.engine === "pyodide-wasm" && (run.stdout || run.stderr) && (
            <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-slate-900 p-2 text-ui-2xs leading-relaxed text-slate-100">
              {[run.stdout, run.stderr].filter(Boolean).join("\n")}
            </pre>
          )}

          {run.engine === "duckdb-wasm" && table && grid.length > 0 && (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <caption className="flex items-center gap-1 pb-1 text-left text-slate-500">
                  <Table className="h-3.5 w-3.5" aria-hidden="true" />
                  真实结果集（前 {grid.length} 行，共 {table.rows.length} 行）
                </caption>
                <thead>
                  <tr>
                    {table.columns.map((column) => (
                      <th key={column} scope="col" className="border-b border-slate-200 px-2 py-1 font-bold text-slate-700">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grid.map((row, rowIndex) => (
                    <tr key={rowIndex} className="odd:bg-slate-50">
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="border-b border-slate-100 px-2 py-1 text-slate-600">
                          {cell === null ? "NULL" : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {footnote && !running && <p className="mt-2 text-slate-500">{footnote}</p>}
    </section>
  );
}
