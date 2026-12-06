import { dbClient } from './api-client';
import type { EvaluationV2 } from '@/ai/evaluation-contract';
import type { InterviewPlan } from '@/ai/interview/plan';

export interface TopPrediction {
  question: string;
  rationale: string;
  keyPointsToHit: string[];
}

export interface TimelineEvent {
  id: string;
  timestamp: number;
  type: 'question' | 'answer' | 'feedback' | 'milestone' | 'warning';
  title: string;
  description?: string;
  metadata?: Record<string, unknown>;
  messageId?: string;
}

export interface Interview {
  id?: number;
  title?: string;
  jobDescription?: string;
  resumeText?: string;
  includeCoding?: boolean;
  problemStatement?: string;
  cheatsheet?: string[];
  stressTest?: boolean;
  topPredictions?: TopPrediction[];
  status: 'pending' | 'in_progress' | 'completed';
  /**
   * Phase 7 goal-based session config. All optional/additive: older rows
   * and direct /interview links simply run engine defaults.
   */
  interviewType?: string;
  customTypeDescription?: string;
  difficulty?: string;
  timeBudgetSec?: number;
  plan?: InterviewPlan;
  radarScores?: {
    logic: number;
    expression: number;
    professionalism: number;
    confidence: number;
    pressure: number;
    bodyLanguage: number;
    systemDesign?: number;
  };
  qaReview?: {
    question: string;
    userAnswer: string;
    flaws: string;
    perfectRewrite: string;
  }[];
  deliveryStats?: {
    wpm: number;
    fillerWords: number;
    /** Phase 8 observable analytics (all optional/additive). */
    interruptions?: number;
    avgAnswerSec?: number;
    avgRoundTripMs?: number;
    sttAvgConfidence?: number;
    sttFinals?: number;
    sttReconnects?: number;
    /** Phase 13 latency breakdown averages, ms (optional/additive). */
    ttftMs?: number;
    whisperMs?: number;
    ttsStartupMs?: number;
  };
  hireVerdict?: 'strong_hire' | 'hire' | 'leaning_hire' | 'leaning_no_hire' | 'no_hire';
  verdictRationale?: string;
  /**
   * Phase 4 evidence-grounded evaluation. Written by all NEW sessions.
   * Legacy fields above are read-only history (see eval-compat adapter).
   */
  evaluationV2?: EvaluationV2;
  /**
   * 2026 Agentic mode. Local-only by design: the audit log is behavioural data
   * about one session and the report reads it from the same row the rest of the
   * report renders from. Absent on every classic session and on all legacy rows.
   */
  interviewMode?: "classic" | "agentic";
  copilotAudit?: {
    id: string;
    at: number;
    trapId: string;
    prompt: string;
    replyKind: "code" | "summary" | "handwave";
    reply: string;
    insertedIntoEditor: boolean;
    ranAfterInsert: boolean;
    editedAfterInsert: boolean;
    note: string;
  }[];
  councilDebate?: {
    technicalAdvisor: { stance: string; reasoning: string };
    hrAdvisor: { stance: string; reasoning: string };
    cultureFitAdvisor: { stance: string; reasoning: string };
  };
  timelineEvents?: TimelineEvent[];
  matchData?: {
    overallScore: number;
    alignedSkills: string[];
    missingSkills: string[];
    recommendations: string[];
    // Phase 9 grounding passthrough: alignment envelope persisted alongside
    // the adapted shape so the dashboard can render "Basis in your documents".
    // Optional — legacy rows without them render exactly as before.
    evidence?: string[];
    confidence?: "high" | "medium" | "low";
  };
  culturalTraits?: {
    trait: string;
    score: number;
    evidence: string;
  }[];
  trainingRoadmap?: {
    technical: string[];
    behavioral: string[];
    resources: string[];
  };
  /**
   * Candidate objections to scored dimensions (migration 007). Append-only from
   * the client: the report states a level, and the person it describes is
   * allowed to say "I disagree, and here is why" without that objection being
   * silently dropped. Reading it never changes a score.
   */
  reportDisputes?: ReportDispute[];
  transcript?: {
    id: string;
    role: string;
    content: string;
    createdAt?: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

/**
 * One recorded objection. `reason` is a closed vocabulary on purpose: a free
 * text field would make the calibration queue unreadable, and the four values
 * map to the four things a candidate can actually dispute about an
 * evidence-grounded score.
 *
 *   evidence   — the quotes are not what I said, or are out of context
 *   rubric     — the anchor level applied does not match the rubric's wording
 *   transcript — part of my answer is missing from the record
 *   other      — anything else; `note` carries it
 */
export type ReportDisputeReason = "evidence" | "rubric" | "transcript" | "other";

export interface ReportDispute {
  /** Dimension id from the evaluation (`depth`, `communication`, …). */
  dimensionId: string;
  reason: ReportDisputeReason;
  /** Optional detail, capped at 500 chars by the writer. */
  note?: string;
  /** ISO timestamp; set by the writer, never by the reader. */
  createdAt: string;
}

export interface OramaIndexData {
  id: string;
  data: unknown;
  updatedAt: Date;
  /** Phase B4-fix: owner partition column (UUID session id; absent = legacy global row). */
  user_id?: string;
}

export interface PracticeSession {
  id?: number;
  questionId: string;
  questionTitle: string;
  category: string;
  answer: string;
  score: number;
  strengths: string[];
  improvements: string[];
  /**
   * Practice evidence persistence (EVALUATION_V2 §9): verbatim quotes +
   * evaluator confidence behind the score. Optional/additive — older rows
   * without them render exactly as before (history preserved, never rewritten).
   */
  evidence?: string[];
  confidence?: "high" | "medium" | "low";
  createdAt: Date;
}

export interface CandidateEvaluation {
  id?: number;
  candidateId: string;
  notes: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface Assessment {
  id?: number;
  title: string;
  jobDescription: string;
  questions: {
    question: string;
    rationale: string;
    expectedSkills: string[];
  }[];
  createdAt: Date;
  updatedAt: Date;
}

export interface Achievement {
  id?: number;
  code: string;
  title: string;
  description: string;
  icon: string;
  unlockedAt: Date;
}

export interface TelemetryEvent {
  id?: number;
  endpoint: string;
  latencyMs: number;
  status: 'success' | 'error';
  errorMessage?: string;
  timestamp: Date;
}

const db = dbClient;

export { db };

/**
 * Why a write/read against Postgres failed, in the three buckets the UI can act
 * on. `setup/page.tsx` used to report every failure as "Database unavailable",
 * which is how a missing-column bug stayed invisible: the message sent each
 * next investigation toward the connection instead of the schema.
 *
 * Client-safe on purpose — src/app/setup/page.tsx is a client component, so it
 * cannot import the server-only src/lib/api/classify-error.ts.
 */
export type DbFailure = "schema_drift" | "unreachable" | "unowned_write" | "other";

const SCHEMA_DRIFT_CODES = new Set([
  "42703", // undefined_column
  "PGRST204", // column absent from the PostgREST schema cache
]);
// stampOwner refuses to write candidate content with no owner, so the caller can
// say "not saved, sign in with an account" instead of "the database is down".
const UNOWNED_WRITE_CODES = new Set(["NO_OWNER"]);
const UNREACHABLE_CODES = new Set([
  "ECONNRESET",
  "ETIMEDOUT",
  "ENOTFOUND",
  "ECONNREFUSED",
  "EAI_AGAIN",
]);

export function classifyDbFailure(err: unknown): DbFailure {
  const e = err as { code?: unknown; message?: unknown } | null | undefined;
  const code = typeof e?.code === "string" ? e.code : "";
  if (UNOWNED_WRITE_CODES.has(code)) return "unowned_write";
  if (SCHEMA_DRIFT_CODES.has(code)) return "schema_drift";
  if (UNREACHABLE_CODES.has(code)) return "unreachable";
  const message = typeof e?.message === "string" ? e.message : "";
  if (/does not exist|schema cache/i.test(message)) return "schema_drift";
  if (/fetch failed|network error|socket hang up/i.test(message)) return "unreachable";
  return "other";
}
