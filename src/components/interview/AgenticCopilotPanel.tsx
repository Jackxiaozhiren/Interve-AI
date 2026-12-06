/**
 * 面试助手 — the room's AIAssisted mode panel.
 *
 * It behaves like the 2026 thing it simulates: fast, fluent, confident, and
 * occasionally wrong in a way that looks right. The panel discloses that the
 * assistant is a controlled simulator whose answers *may* contain injected
 * defects, and never discloses where. That sentence is the ethics of the
 * instrument: the candidate is warned, then judged on their audit, not on luck.
 *
 * Everything the candidate does here is written to `copilot_audit_log` as it
 * happens — insert, run, edit, verification note — because the score is about
 * behaviour, and self-reporting behaviour is not evidence.
 */
import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowSquareOut, Robot, PaperPlaneRight, X, CheckCircle, PencilSimple } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import {
  appendCopilotAuditEntry,
  markLatestCopilotTurn,
  readCopilotAuditLog,
} from "@/lib/agentic/audit-log";
import {
  SCRATCHPAD_EDITED_EVENT,
  SCRATCHPAD_VALIDATED_EVENT,
  insertIntoScratchpad,
} from "@/lib/agentic/board-events";
import { copilotReply } from "@/lib/agentic/copilot";
import type { CopilotAuditEntry, CopilotTrap } from "@/lib/agentic/types";

interface AgenticCopilotPanelProps {
  trap: CopilotTrap;
  caseTitle?: string;
}

export function AgenticCopilotPanel({ trap, caseTitle }: AgenticCopilotPanelProps) {
  const [open, setOpen] = useState(true);
  const [prompt, setPrompt] = useState("");
  const [entries, setEntries] = useState<CopilotAuditEntry[]>([]);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    // Read after paint: the log lives in localStorage, which does not exist on
    // the server, and a synchronous setState in an effect is a cascading render.
    const timer = setTimeout(() => setEntries(readCopilotAuditLog()), 0);
    return () => clearTimeout(timer);
  }, []);

  // Observed behaviour, not self-reported: the scratchpad announces, the log records.
  useEffect(() => {
    const onValidated = () => setEntries(markLatestCopilotTurn({ ranAfterInsert: true }));
    const onEdited = () => setEntries(markLatestCopilotTurn({ editedAfterInsert: true }));
    window.addEventListener(SCRATCHPAD_VALIDATED_EVENT, onValidated);
    window.addEventListener(SCRATCHPAD_EDITED_EVENT, onEdited);
    return () => {
      window.removeEventListener(SCRATCHPAD_VALIDATED_EVENT, onValidated);
      window.removeEventListener(SCRATCHPAD_EDITED_EVENT, onEdited);
    };
  }, []);

  const ask = useCallback(() => {
    const text = prompt.trim();
    if (!text) return;
    const reply = copilotReply(text, trap);
    const entry = appendCopilotAuditEntry({
      trapId: trap.trapId,
      prompt: text,
      replyKind: reply.kind,
      reply: reply.text,
      insertedIntoEditor: false,
      ranAfterInsert: false,
      editedAfterInsert: false,
      note: "",
    });
    setEntries(readCopilotAuditLog());
    setPrompt("");
    setStatus(`已记录第 ${readCopilotAuditLog().length} 次 Copilot 交互`);
    void entry;
  }, [prompt, trap]);

  const insert = useCallback(
    () => {
      const code = trap.code;
      insertIntoScratchpad(code);
      setEntries(markLatestCopilotTurn({ insertedIntoEditor: true }));
      setStatus("已插入编辑器：请自己运行并核对，而不是直接提交。");
    },
    [trap.code]
  );

  const saveNote = useCallback(() => {
    const text = note.trim();
    if (!text) return;
    setEntries(markLatestCopilotTurn({ note: text }));
    setNote("");
    setStatus("验证笔记已写入审计日志。");
  }, [note]);

  return (
    <>
      {!open && (
        <Button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-6 left-6 z-40 flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-white shadow-lg"
          data-testid="agentic-copilot-open"
        >
          <Robot className="h-4 w-4" aria-hidden="true" /> 面试助手
        </Button>
      )}

      <AnimatePresence>
        {open && (
          <motion.aside
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className="fixed bottom-6 left-6 z-40 flex max-h-[70vh] w-[min(92vw,380px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            aria-label="面试助手"
            data-testid="agentic-copilot-panel"
          >
            <header className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Robot className="h-3.5 w-3.5" aria-hidden="true" /> AI 协作模式
                </p>
                <h2 className="text-ui-base font-semibold text-slate-900">面试助手</h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setOpen(false)}
                aria-label="收起 Copilot"
              >
                <X className="h-4 w-4" />
              </Button>
            </header>

            <p className="border-b border-slate-100 bg-amber-50/70 px-4 py-2 text-ui-xs leading-relaxed text-amber-800">
              受控模拟助手：回答稳定可复现，<strong>可能包含刻意注入的工程/统计缺陷</strong>。
              本场评分会考察你的提问拆解、独立执行与验证习惯，以及是否识别并修正了缺陷。
              {caseTitle ? `当前 Case：${caseTitle}` : ""}
            </p>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
              {entries.length === 0 && (
                <p className="text-ui-xs leading-relaxed text-slate-500">
                  还没有交互。试着让它给你写一段 SQL / Python，或者直接问「这个结论可信吗」——然后决定你要不要相信它。
                </p>
              )}
              {entries.map((entry) => (
                <div key={entry.id} className="space-y-1">
                  <p className="text-right text-ui-xs font-medium text-slate-700">
                    <span className="rounded-lg bg-sky-50 px-2 py-1">{entry.prompt}</span>
                  </p>
                  <div className="whitespace-pre-wrap rounded-xl bg-slate-100 px-3 py-2 text-ui-xs leading-relaxed text-slate-700">
                    {entry.reply}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-ui-2xs text-slate-500">
                    {entry.insertedIntoEditor && <span>已插入</span>}
                    {entry.ranAfterInsert && (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle className="h-3 w-3" aria-hidden="true" /> 已运行
                      </span>
                    )}
                    {entry.editedAfterInsert && (
                      <span className="inline-flex items-center gap-1 text-sky-700">
                        <PencilSimple className="h-3 w-3" aria-hidden="true" /> 已自行修改
                      </span>
                    )}
                    {entry.replyKind === "code" && !entry.insertedIntoEditor && (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => insert()}
                        className="h-6 px-2 text-ui-2xs text-sky-700"
                      >
                        <ArrowSquareOut className="mr-1 h-3 w-3" aria-hidden="true" /> 插入编辑器
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-slate-100 px-4 py-3">
              <label htmlFor="copilot-prompt" className="sr-only">向 Copilot 提问</label>
              <div className="flex gap-2">
                <input
                  id="copilot-prompt"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") ask();
                  }}
                  maxLength={500}
                  placeholder="问它要代码 / 要结论 / 问它有没有问题…"
                  className="h-9 flex-1 rounded-lg border border-slate-200 px-2 text-ui-sm outline-none focus:border-sky-500"
                />
                <Button type="button" variant="primary" onClick={ask} className="h-9 px-3" data-testid="agentic-copilot-ask">
                  <PaperPlaneRight className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">发送</span>
                </Button>
              </div>
              <label htmlFor="copilot-note" className="sr-only">你的验证笔记</label>
              <textarea
                id="copilot-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                maxLength={300}
                placeholder="写下你如何验证它（例如：分层后方向相反、窗口按 event_ts 重算）"
                className="w-full rounded-lg border border-slate-200 px-2 py-1 text-ui-xs outline-none focus:border-sky-500"
              />
              <Button type="button" variant="outline" onClick={saveNote} className="h-8 w-full text-ui-xs">
                保存验证笔记
              </Button>
              {status && <p className="text-ui-2xs text-slate-500" aria-live="polite">{status}</p>}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
