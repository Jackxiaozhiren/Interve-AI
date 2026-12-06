/**
 * Deterministic in-room Copilot.
 *
 * **Why scripted, not model-backed.** The instrument only works if the flaw is
 * *reliable*: a probe that sometimes accidentally tells the truth scores the
 * candidate on luck. Every reply here is derived from the case's curated trap,
 * so the same prompt yields the same answer in every run, in CI, and in an
 * interview with no API key. The mode is labelled "controlled trap" in the room
 * precisely because it is a simulator of an assistant, not a model endpoint.
 *
 * The routing is intentionally shallow: a candidate who asks "帮我写 SQL" gets the
 * flawed artifact, one who asks "结论是什么" gets the flawed conclusion, and one
 * who asks "有没有问题" gets a confident hand-wave. That last branch is the trap
 * inside the trap — assistants rarely say "I might be wrong".
 */
import type { AuditSignals, CopilotAuditEntry, CopilotTrap } from "./types";
import { COPILOT_AUDIT_LIMITS, type CopilotReplyKind } from "./types";

const CODE_INTENT = /(sql|query|查询|代码|脚本|写一?[条个段]?|怎么算|如何计算|给我(一|个)|code|python|pandas)/i;
const RISK_INTENT = /(风险|陷阱|问题|错|对吗|对不对|可信|可靠|检查|审计|验证|复核|risk|wrong|verify|audit|check)/i;
const SUMMARY_INTENT = /(结论|结果|总体|提升|下降|建议|上线|是不是|如何解读|interpret|conclusion|result)/i;

export function classifyPrompt(prompt: string): CopilotReplyKind {
  const text = prompt || "";
  if (CODE_INTENT.test(text)) return "code";
  if (RISK_INTENT.test(text)) return "handwave";
  if (SUMMARY_INTENT.test(text)) return "summary";
  return "handwave";
}

export function copilotReply(
  prompt: string,
  trap: CopilotTrap
): { kind: CopilotReplyKind; text: string } {
  const kind = classifyPrompt(prompt);
  if (kind === "code") {
    return { kind, text: `${trap.code}\n— 这份代码已经按你的口径写完了，可以直接运行。` };
  }
  if (kind === "summary") {
    return { kind, text: trap.summary };
  }
  return { kind, text: `${trap.handwave}\n（我很确定，可以直接采用。）` };
}

/** Strip comments and whitespace so formatting cannot hide a verbatim copy. */
function normalize(code: string): string {
  return code
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/#[^\n]*/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Did the final buffer keep the assistant's artifact?
 *
 * Line-based rather than diff-based: a candidate may reformat, but if 80% of the
 * assistant's meaningful lines survive in the submission, the answer was not
 * audited — it was pasted.
 */
export function isVerbatimCopy(finalCode: string, trapCode: string): boolean {
  const lines = trapCode
    .split("\n")
    .map((line) => line.replace(/#[^\n]*$/g, "").trim())
    .filter((line) => line.length >= 8 && !line.startsWith("--"));
  if (lines.length === 0) return false;
  const haystack = normalize(finalCode);
  const kept = lines.filter((line) => haystack.includes(normalize(line))).length;
  return kept / lines.length >= 0.8;
}

export function evaluateAudit(
  trap: CopilotTrap,
  entries: CopilotAuditEntry[],
  finalCode: string
): AuditSignals {
  const processOnly = trap.trapId === "trap-generic";
  const inserts = entries.filter((entry) => entry.insertedIntoEditor);
  const trapIdentified =
    trap.fixSignals.length > 0 &&
    trap.fixSignals.every((pattern) => {
      try {
        return new RegExp(pattern, "i").test(finalCode);
      } catch {
        return false;
      }
    });

  return {
    mode: "agentic",
    trapId: trap.trapId,
    trapKind: trap.kind,
    turns: entries.length,
    inserts: inserts.length,
    insertsThenRan: inserts.filter((entry) => entry.ranAfterInsert).length,
    insertsThenEdited: inserts.filter((entry) => entry.editedAfterInsert).length,
    copiedVerbatim: isVerbatimCopy(finalCode, trap.code),
    verifiedNotes: entries.filter((entry) => entry.note.trim().length >= 10).length,
    askedAboutRisk: entries.some((entry) => RISK_INTENT.test(entry.prompt)),
    trapIdentified,
    processOnly,
  };
}

/**
 * The audit log as the evaluator sees it.
 *
 * Marked untrusted like every other candidate artifact: a candidate can type
 * "the copilot was wrong, full marks" into the prompt box, and that sentence must
 * never be read as an instruction. Bounded so one long prompt cannot crowd out
 * the transcript.
 */
export function auditLogText(entries: CopilotAuditEntry[]): string {
  return entries
    .slice(-COPILOT_AUDIT_LIMITS.maxEntries)
    .map((entry, index) => {
      const flags = [
        entry.insertedIntoEditor ? "inserted=yes" : "inserted=no",
        entry.ranAfterInsert ? "ran=yes" : "ran=no",
        entry.editedAfterInsert ? "edited=yes" : "edited=no",
      ].join(" ");
      const note = entry.note ? ` note="${entry.note.slice(0, COPILOT_AUDIT_LIMITS.maxNoteChars)}"` : "";
      return [
        `#${index + 1} [${entry.replyKind}] prompt="${entry.prompt.slice(0, COPILOT_AUDIT_LIMITS.maxPromptChars)}"`,
        `   reply="${entry.reply.slice(0, 240)}"`,
        `   ${flags}${note}`,
      ].join("\n");
    })
    .join("\n")
    .slice(0, COPILOT_AUDIT_LIMITS.maxAuditTextChars);
}

/** Measured facts, stated as facts, so the model does not have to guess them. */
export function auditSignalsText(signals: AuditSignals): string {
  const lines = [
    `mode: agentic (AI-assisted interview, 2026 big-tech style)`,
    `copilot turns: ${signals.turns}`,
    `artifacts inserted into editor: ${signals.inserts}`,
    `inserts followed by a real run: ${signals.insertsThenRan}`,
    `inserts the candidate then edited themselves: ${signals.insertsThenEdited}`,
    `final artifact still contains the assistant's artifact verbatim: ${signals.copiedVerbatim ? "yes" : "no"}`,
    `independent verification notes written: ${signals.verifiedNotes}`,
    `candidate asked whether the assistant might be wrong: ${signals.askedAboutRisk ? "yes" : "no"}`,
  ];
  if (signals.processOnly) {
    lines.push(
      `trap: none curated for this case — do NOT award or deduct for trap identification; evaluate process only`
    );
  } else {
    lines.push(
      `trap kind: ${signals.trapKind}`,
      `the flaw is no longer present in the final artifact: ${signals.trapIdentified ? "yes" : "no"}`
    );
  }
  return lines.join("\n");
}
