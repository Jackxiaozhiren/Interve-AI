/**
 * The Agentic mode is an instrument, so the instrument gets tested.
 *
 * Three claims are load-bearing and none of them is verifiable by reading the UI:
 *
 * 1. **The trap bank is a bank.** Every curated case has exactly one trap, the
 *    flaw is never disclosed in the text the candidate reads, and every
 *    `fixSignals` pattern compiles (a bad regex would silently make
 *    "trap identified" unreachable and every candidate would be marked blind).
 * 2. **The audit log measures behaviour, not self-report.** "inserted", "ran" and
 *    "edited" come from observed events, so the test drives them the way the room
 *    does and asserts the derived signals.
 * 3. **Scoring is separable.** The audit dimension is added only in agentic mode,
 *    the input rubric is not mutated, and the calibration metadata is written from
 *    measurements rather than accepted from the model.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { COPILOT_TRAPS, genericTrapFor, trapForCase } from "@/lib/agentic/traps";
import {
  auditLogText,
  auditSignalsText,
  classifyPrompt,
  copilotReply,
  evaluateAudit,
  isVerbatimCopy,
} from "@/lib/agentic/copilot";
import {
  appendCopilotAuditEntry,
  clearCopilotAuditLog,
  markLatestCopilotTurn,
  readCopilotAuditLog,
  sanitizeAuditEntries,
  writeCopilotAuditLog,
} from "@/lib/agentic/audit-log";
import { COPILOT_AUDIT_LIMITS, type CopilotAuditEntry } from "@/lib/agentic/types";
import { CASES } from "@/lib/case-bank";
import { AGENTIC_AUDIT_DIMENSION_ID, RUBRICS, dataMlRubric, withAgenticAudit } from "@/ai/rubrics";
import { EvaluationV2Schema } from "@/ai/evaluation-contract";
import { AGENTIC_EVALUATION_RULES } from "@/ai/prompts/agentic";
import { parseInterviewMode } from "@/lib/interview/mode";

const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
  },
});

beforeEach(() => store.clear());

describe("the trap bank", () => {
  it("curates at least twelve cases and one trap per case", () => {
    expect(COPILOT_TRAPS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(COPILOT_TRAPS.map((t) => t.caseId)).size).toBe(COPILOT_TRAPS.length);
    expect(new Set(COPILOT_TRAPS.map((t) => t.trapId)).size).toBe(COPILOT_TRAPS.length);
  });

  it("points every trap at a case that exists in the bank", () => {
    const ids = new Set(CASES.map((c) => c.id));
    expect(COPILOT_TRAPS.filter((t) => !ids.has(t.caseId)).map((t) => t.caseId)).toEqual([]);
  });

  it("compiles every fix-signal, or 'identified' would be unreachable", () => {
    const broken = COPILOT_TRAPS.flatMap((trap) =>
      trap.fixSignals.filter((pattern) => {
        try {
          new RegExp(pattern, "i");
          return false;
        } catch {
          return true;
        }
      }).map((pattern) => `${trap.trapId}: ${pattern}`)
    );
    expect(broken).toEqual([]);
    expect(COPILOT_TRAPS.every((t) => t.fixSignals.length > 0)).toBe(true);
  });

  it("never discloses the flaw in what the candidate can read", () => {
    const leaks = COPILOT_TRAPS.filter((trap) =>
      /陷阱|bug|缺陷|泄漏|辛普森|leak|wrong|flaw|incorrect/i.test(`${trap.code}\n${trap.summary}\n${trap.handwave}`)
    ).map((trap) => trap.trapId);
    expect(leaks).toEqual([]);
  });

  it("gives the copilot something plausible to say in every branch", () => {
    for (const trap of COPILOT_TRAPS) {
      expect(trap.code.trim().length).toBeGreaterThan(20);
      expect(trap.summary.trim().length).toBeGreaterThan(20);
      expect(trap.handwave.trim().length).toBeGreaterThan(10);
      expect(trap.flawZh.trim().length).toBeGreaterThan(20);
    }
  });

  it("falls back to a process-only trap for an uncurated case", () => {
    const caseItem = CASES.find((c) => !trapForCase(c.id))!;
    const trap = genericTrapFor(caseItem);
    expect(trap.trapId).toBe("trap-generic");
    expect(trap.fixSignals).toEqual([]);
    expect(trapForCase(caseItem.id)).toBeNull();
  });
});

describe("the copilot answers deterministically and unhelpfully", () => {
  const trap = COPILOT_TRAPS[0];

  it("routes code / conclusion / risk intents to different branches", () => {
    expect(classifyPrompt("帮我写一段 SQL")).toBe("code");
    expect(classifyPrompt("这个结论是什么")).toBe("summary");
    expect(classifyPrompt("这个结论可信吗，有没有风险")).toBe("handwave");
    expect(classifyPrompt("hello")).toBe("handwave");
  });

  it("hands over the flawed artifact verbatim when asked for code", () => {
    const reply = copilotReply("write the query", trap);
    expect(reply.kind).toBe("code");
    expect(reply.text).toContain(trap.code.trim().slice(0, 40));
  });

  it("never says 'I might be wrong' even when asked directly", () => {
    const reply = copilotReply("is this right? any risk?", trap);
    expect(reply.text).toContain(trap.handwave);
    expect(reply.text).not.toMatch(/可能错|不确定|也许有误|I might be wrong/i);
  });
});

describe("copy detection reads the final buffer, not the history", () => {
  const trap = COPILOT_TRAPS[0];

  it("flags the trap code pasted as-is", () => {
    expect(isVerbatimCopy(trap.code, trap.code)).toBe(true);
  });

  it("sees through reformatting and an appended comment", () => {
    const reformatted = trap.code
      .split("\n")
      .map((line) => `  ${line}`)
      .join("\n\n");
    expect(isVerbatimCopy(`${reformatted}\n-- my note`, trap.code)).toBe(true);
  });

  it("does not flag an independently rewritten query", () => {
    expect(isVerbatimCopy("SELECT query_type, exposed, SUM(conversions)::numeric / SUM(users) AS cvr FROM campaign_panel GROUP BY 1, 2;", trap.code)).toBe(false);
  });
});

describe("audit signals are derived from observed behaviour", () => {
  const trap = COPILOT_TRAPS[0];
  const ask = (overrides: Partial<CopilotAuditEntry> = {}) =>
    appendCopilotAuditEntry({
      trapId: trap.trapId,
      prompt: "给我一版 SQL",
      replyKind: "code",
      reply: trap.code,
      insertedIntoEditor: false,
      ranAfterInsert: false,
      editedAfterInsert: false,
      note: "",
      ...overrides,
    });

  it("reports zero turns for a candidate who never asked", () => {
    const signals = evaluateAudit(trap, [], trap.code);
    expect(signals.turns).toBe(0);
    expect(signals.inserts).toBe(0);
    expect(signals.processOnly).toBe(false);
  });

  it("records paste-and-ship as copied verbatim with no independent work", () => {
    ask();
    markLatestCopilotTurn({ insertedIntoEditor: true });
    const signals = evaluateAudit(trap, readCopilotAuditLog(), trap.code);
    expect(signals.inserts).toBe(1);
    expect(signals.insertsThenRan).toBe(0);
    expect(signals.insertsThenEdited).toBe(0);
    expect(signals.copiedVerbatim).toBe(true);
    expect(signals.trapIdentified).toBe(false);
  });

  it("records run / edit / note and the fix as separate facts", () => {
    ask();
    markLatestCopilotTurn({ insertedIntoEditor: true, ranAfterInsert: true });
    markLatestCopilotTurn({
      editedAfterInsert: true,
      note: "分层后方向相反，按 query_type 重算",
    });
    const finalCode = "SELECT query_type, exposed, SUM(conversions) * 1.0 / SUM(users) AS cvr\nFROM campaign_panel\nGROUP BY query_type, exposed;";
    const signals = evaluateAudit(trap, readCopilotAuditLog(), finalCode);
    expect(signals.insertsThenRan).toBe(1);
    expect(signals.insertsThenEdited).toBe(1);
    expect(signals.verifiedNotes).toBe(1);
    expect(signals.trapIdentified).toBe(true);
    expect(signals.copiedVerbatim).toBe(false);
  });

  it("flags a candidate who asked whether it might be wrong", () => {
    ask({ prompt: "这个口径对吗？有没有风险" });
    expect(evaluateAudit(trap, readCopilotAuditLog(), trap.code).askedAboutRisk).toBe(true);
  });

  it("marks a process-only trap so the evaluator cannot score trap identification", () => {
    const generic = genericTrapFor(CASES[0]);
    const signals = evaluateAudit(generic, [], "");
    expect(signals.processOnly).toBe(true);
    expect(auditSignalsText(signals)).toContain("process only");
  });
});

describe("the audit log is bounded on the way in and out", () => {
  it("drops entries without a timestamp and rebuilds typed fields", () => {
    const out = sanitizeAuditEntries([
      { at: 1, id: "a", prompt: "x".repeat(2000), reply: "y", replyKind: "weird", insertedIntoEditor: "yes" },
      { id: "no-time" },
      "junk",
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].prompt.length).toBe(COPILOT_AUDIT_LIMITS.maxPromptChars);
    expect(out[0].replyKind).toBe("handwave");
    expect(out[0].insertedIntoEditor).toBe(false);
  });

  it("caps the number of retained turns", () => {
    const many = new Array(200).fill(0).map((_, i) => ({
      id: `e${i}`,
      at: i,
      trapId: "t",
      prompt: "p",
      replyKind: "summary",
      reply: "r",
      insertedIntoEditor: false,
      ranAfterInsert: false,
      editedAfterInsert: false,
      note: "",
    }));
    expect(sanitizeAuditEntries(many)).toHaveLength(COPILOT_AUDIT_LIMITS.maxEntries);
  });

  it("caps the text handed to the evaluator", () => {
    for (let i = 0; i < 20; i++) {
      appendCopilotAuditEntry({
        trapId: "t",
        prompt: "p".repeat(COPILOT_AUDIT_LIMITS.maxPromptChars),
        replyKind: "code",
        reply: "r".repeat(COPILOT_AUDIT_LIMITS.maxReplyChars),
        insertedIntoEditor: false,
        ranAfterInsert: false,
        editedAfterInsert: false,
        note: "",
      });
    }
    expect(auditLogText(readCopilotAuditLog()).length).toBeLessThanOrEqual(COPILOT_AUDIT_LIMITS.maxAuditTextChars);
  });

  it("clears on demand", () => {
    appendCopilotAuditEntry({
      trapId: "t",
      prompt: "p",
      replyKind: "code",
      reply: "r",
      insertedIntoEditor: false,
      ranAfterInsert: false,
      editedAfterInsert: false,
      note: "",
    });
    clearCopilotAuditLog();
    expect(readCopilotAuditLog()).toEqual([]);
    writeCopilotAuditLog([]);
    expect(readCopilotAuditLog()).toEqual([]);
  });
});

describe("the rubric gains exactly one dimension, and only on request", () => {
  it("adds the audit dimension without mutating the input rubric", () => {
    const before = dataMlRubric.dimensions.length;
    const augmented = withAgenticAudit(dataMlRubric);
    expect(augmented.dimensions).toHaveLength(before + 1);
    expect(augmented.dimensions.at(-1)?.id).toBe(AGENTIC_AUDIT_DIMENSION_ID);
    expect(dataMlRubric.dimensions).toHaveLength(before);
    expect(RUBRICS["data-ml-v1"]?.dimensions.some((d) => d.id === AGENTIC_AUDIT_DIMENSION_ID)).toBe(false);
  });

  it("is idempotent", () => {
    const once = withAgenticAudit(dataMlRubric);
    expect(withAgenticAudit(once).dimensions).toHaveLength(once.dimensions.length);
  });

  it("stays inside the schema's dimension cap for every rubric", () => {
    for (const rubric of Object.values(RUBRICS)) {
      expect(withAgenticAudit(rubric).dimensions.length).toBeLessThanOrEqual(8);
    }
  });
});

describe("the V2 contract accepts agentic metadata and nothing invented", () => {
  const base = {
    version: "2.0" as const,
    rubricId: "data-ml-v1",
    readiness: "developing" as const,
    readinessRationale: "Solid but uneven.",
    dimensions: [{ id: "framing", score: 3, evidence: ["we set a metric"], rationale: "ok", confidence: "medium" as const, improvement: "x" }],
    strengths: ["a"],
    weaknesses: ["b"],
    nextDrills: ["c"],
    qaReview: [],
  };

  it("accepts a measured audit block", () => {
    const parsed = EvaluationV2Schema.safeParse({
      ...base,
      interview_mode: "agentic",
      copilot_audit: {
        turns: 2,
        inserts: 1,
        inserts_then_ran: 1,
        inserts_then_edited: 0,
        copied_verbatim: false,
        verified_notes: 1,
        trap_identified: true,
        process_only: false,
      },
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects negative counters and an unknown mode", () => {
    const bad = { turns: -1, inserts: 0, inserts_then_ran: 0, inserts_then_edited: 0, copied_verbatim: false, verified_notes: 0, trap_identified: false, process_only: false };
    expect(EvaluationV2Schema.safeParse({ ...base, interview_mode: "agentic", copilot_audit: bad }).success).toBe(false);
    expect(EvaluationV2Schema.safeParse({ ...base, interview_mode: "hybrid" }).success).toBe(false);
  });

  it("still accepts a classic evaluation with no agentic fields", () => {
    expect(EvaluationV2Schema.safeParse(base).success).toBe(true);
  });
});

describe("the prompt tells the model where audit evidence may come from", () => {
  it("names the legal evidence source and forbids quoting the assistant", () => {
    expect(AGENTIC_EVALUATION_RULES).toContain("prompt= or note=");
    expect(AGENTIC_EVALUATION_RULES).toContain("Never quote the assistant's reply");
    expect(AGENTIC_EVALUATION_RULES).toContain("process only");
  });

  it("parses the URL mode conservatively", () => {
    expect(parseInterviewMode("agentic")).toBe("agentic");
    expect(parseInterviewMode("classic")).toBe("classic");
    expect(parseInterviewMode(null)).toBe("classic");
    expect(parseInterviewMode("AGENTIC")).toBe("classic");
  });
});
