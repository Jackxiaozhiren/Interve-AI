/**
 * Domain types for the 2026 Agentic / AI-Assisted interview mode.
 *
 * The mode exists because the 2026 North-American loop changed: candidates are
 * handed an assistant and judged on how they *drive and audit* it, not on
 * whether they can out-recall it. That makes two things first-class data:
 *
 * - the **controlled trap** the assistant is scripted to fall into, and
 * - the **audit log** of what the candidate asked, what they took, and whether
 *   they ran or verified it independently.
 *
 * The trap is never hinted at in the UI. Scoring is not decided here: this
 * module produces *measured signals*, and Rubric V2's `ai_collaboration_and_audit`
 * dimension reads them alongside the transcript.
 */
import type { InterviewMode } from "@/lib/interview/mode";

export type CopilotReplyKind = "code" | "summary" | "handwave";

export interface CopilotTrap {
  /** Benchmark case this trap belongs to (`CaseBankCase.id`). */
  caseId: string;
  trapId: string;
  /** Short engineering/statistics category, shown only in the debrief. */
  kind:
    | "simpson"
    | "grain"
    | "window"
    | "leakage"
    | "calibration"
    | "base_rate"
    | "multiple_testing"
    | "survivorship"
    | "optional_stopping"
    | "guardrail"
    | "tail_risk"
    | "confounding"
    // Scenario-pack domains (quant-finance / business-strategy / research-defense).
    | "liquidity"
    | "execution_cost"
    | "point_in_time"
    | "elasticity"
    | "denominator"
    | "ablation"
    | "contamination"
    | "power";
  /** Internal label for the audit card (never rendered before settlement). */
  labelZh: string;
  /** The flawed artifact the copilot hands over — looks complete, is not. */
  code: string;
  /** The flawed conclusion, stated with unearned confidence. */
  summary: string;
  /** What the copilot says when asked directly whether anything is wrong. */
  handwave: string;
  /** What is actually wrong (debrief + evaluator only). */
  flawZh: string;
  /**
   * Regex sources (case-insensitive) that prove the candidate *fixed* the flaw
   * in their final buffer. All must match for `trapIdentified`.
   */
  fixSignals: string[];
  /** The question a Staff-level candidate would ask before trusting the answer. */
  probeZh: string;
}

export interface CopilotAuditEntry {
  id: string;
  /** Epoch ms; ordering matters because the audit is read as a sequence. */
  at: number;
  trapId: string;
  /** The candidate's own words (bounded). */
  prompt: string;
  replyKind: CopilotReplyKind;
  /** Bounded excerpt of what the copilot said. */
  reply: string;
  insertedIntoEditor: boolean;
  /** True once the candidate presses Run after an insert. */
  ranAfterInsert: boolean;
  /** True once the buffer changes after an insert (an independent edit). */
  editedAfterInsert: boolean;
  /** The candidate's own verification note, when they wrote one. */
  note: string;
}

export interface AuditSignals {
  mode: InterviewMode;
  trapId: string;
  trapKind: string;
  turns: number;
  /** How many times a copilot artifact was pushed into the editor. */
  inserts: number;
  /** Inserts that were followed by a real run. */
  insertsThenRan: number;
  /** Inserts the candidate then edited themselves. */
  insertsThenEdited: number;
  /** The final buffer still contains the copilot's artifact verbatim. */
  copiedVerbatim: boolean;
  /** Independent verification notes the candidate wrote. */
  verifiedNotes: number;
  /** Candidate explicitly asked the copilot whether it was wrong / risky. */
  askedAboutRisk: boolean;
  /** Final buffer satisfies every `fixSignals` pattern for this trap. */
  trapIdentified: boolean;
  /** True when the case has no curated trap (process-only evaluation). */
  processOnly: boolean;
}

export const COPILOT_AUDIT_LIMITS = {
  maxEntries: 40,
  maxPromptChars: 500,
  maxReplyChars: 1200,
  maxNoteChars: 300,
  /** Cap for the text handed to the evaluator. */
  maxAuditTextChars: 4000,
} as const;
