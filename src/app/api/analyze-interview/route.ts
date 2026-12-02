import { generateObject } from "ai";
import { z } from "zod";
import { guardRequest, okResponse, errorResponse, applyQuotaHeaders } from "@/lib/api/guard";
import { logApi } from "@/lib/api/logging";
import { classifyUpstreamError } from "@/lib/api/classify-error";
import { resolveInterviewModel, FALLBACK_MAX_RETRIES, repairZhipuJson } from "@/ai/providers/registry";
import { withModelFallback } from "@/ai/providers/fallback";
import { isMockEnabled, mockJson, mockV2Evaluation } from "@/ai/providers/mock";
import { consumeHostedCredit } from "@/lib/billing/entitlements";
import { RUBRICS, selectRubricId } from "@/ai/rubrics";
import { getInterviewType } from "@/ai/interview/types";
import {
  EVALUATION_VERSION,
  EvaluationV2Schema,
  isThinEvaluationText,
  repairEvaluationText,
  type EvaluationV2,
} from "@/ai/evaluation-contract";
import {
  buildEvaluationSystemPrompt,
  buildEvaluationUserPrompt,
} from "@/ai/prompts/evaluation";

export const runtime = 'nodejs';
// The lane below waits 170s. A function whose budget equals its guard's wait can
// never answer: the platform kill and the abort land on the same instant and the
// kill wins, which is the opaque, unlogged failure this route exists to avoid —
// so the outer bound carries the margin instead of shortening the measured 170s
// headroom the evaluation needs. Hobby's ceiling is 300s.
export const maxDuration = 180;

const ROUTE = "analyze-interview";

const BodySchema = z.object({
  messages: z.array(z.record(z.string(), z.unknown())).min(1).max(200),
  framework: z.string().max(64).optional(),
  // Phase 7: canonical interview type. Framework keeps precedence for
  // explicit non-general formats (backward compatible with old clients).
  interviewType: z.string().max(64).optional(),
  // Route A: en = English interviewer, bilingual = English follow-ups with a
  // Chinese + English debrief. Defaults to zh for backward compatibility.
  reviewLanguage: z.enum(["zh", "en", "bilingual"]).optional(),
  // Multimodal evidence is capped here, not in the prompt: a client cannot
  // smuggle an unbounded transcript through an artifact field.
  codeContext: z.string().max(8000).optional(),
  systemDesignContext: z.string().max(4000).optional(),
  dataContext: z.string().max(4000).optional(),
  codeValidation: z.string().max(4000).optional(),
});

export async function POST(req: Request) {
  const gate = await guardRequest(req, {
    route: ROUTE,
    schema: BodySchema,
    maxBytes: 1024 * 1024,
    rateLimit: { limit: 10, windowMs: 60_000 },
    // A full V2 evaluation is the most expensive single call in the product.
    sessionBudget: { maxTurns: 8, maxTokens: 160_000 },
    // Measured 2026-09-13 (free glm-4-flash): TTFT ~1s but full V2 eval
    // streams ~70 chars/s, so a short interview needs ~63s end-to-end.
    // nodejs runtime (not edge: edge needs first byte within 25s for
    // long responses) + 170s wait inside the 180s function above.
    timeoutMs: 170000,
  });
  if (!gate.ok) return gate.response;
  const { requestId, data, signal, quota } = gate.ctx;
  const { messages, framework, interviewType, reviewLanguage, codeContext, systemDesignContext, dataContext, codeValidation } = data as {
    messages: unknown[];
    framework?: string;
    interviewType?: string;
    reviewLanguage?: "zh" | "en" | "bilingual";
    codeContext?: string;
    systemDesignContext?: string;
    dataContext?: string;
    codeValidation?: string;
  };
  if (isMockEnabled()) return applyQuotaHeaders(mockJson(ROUTE, mockV2Evaluation(), requestId), quota);
  // Cloud mode spends one hosted credit before any model call; open-source
  // mode is a no-op and never touches the network.
  const credit = await consumeHostedCredit(gate.ctx.session.id);
  if (credit.kind === "exhausted") {
    return errorResponse("PAYMENT_REQUIRED", "Hosted free trial used — upgrade or use the open-source BYOK mode", 402, requestId);
  }
  if (credit.kind === "unconfigured") {
    return errorResponse("CONFIG_MISCONFIGURED", "Entitlement store is not configured for cloud mode", 503, requestId);
  }
  const startTime = performance.now();

  // Phase 4+7: fixed rubric per interview format. Explicit non-general
  // frameworks keep precedence (old clients); otherwise the canonical
  // interview type selects the rubric; default is general-v1 either way.
  const frameworkRubricId = selectRubricId(framework);
  const rubricId = frameworkRubricId !== "general-v1"
    ? frameworkRubricId
    : getInterviewType(interviewType).rubricId;
  const rubric = RUBRICS[rubricId] ?? RUBRICS["general-v1"];
  const systemPrompt =
    buildEvaluationSystemPrompt(rubric) +
    (rubric.id === "behavioral-v1"
      ? "\n\nSTAR REQUIREMENT: In qaReview flaws, explicitly mark which STAR components were present vs missing (e.g. [S: present] [T: missing] [A: present] [R: missing]) and call out missing components as a major flaw."
      : "") +
    // The default debrief language is Chinese, but an explicit English or
    // bilingual request must not be contradicted one line later by this
    // blanket instruction — the model obeys the system line first.
    (reviewLanguage === "en" || reviewLanguage === "bilingual"
      ? "\n\nWrite the qaReview fields in the languages the REVIEW LANGUAGE block asks for; keep trainingRoadmap in Simplified Chinese."
      : "\n\nProvide all textual analysis and reasoning in Chinese.");
  const prompt = buildEvaluationUserPrompt(messages, framework, rubric, reviewLanguage, {
    codeContext,
    systemDesignContext,
    dataContext,
    codeValidation,
  });

  try {
    // Cost-aware routing: short interviews use flash, long ones thinking.
    const transcriptLength = JSON.stringify(messages).length;
    const { model: primaryModel, modelId } = resolveInterviewModel(messages.length, transcriptLength);

    const outcome = await withModelFallback({
      route: ROUTE,
      requestId,
      startTime,
      primaryModel,
      primaryModelId: modelId,
      run: async (model, reportUsage) => {
        const result = await generateObject({
          model,
          maxRetries: FALLBACK_MAX_RETRIES,
          abortSignal: signal,
          schema: EvaluationV2Schema,
          // Zhipu chat models ignore json_schema and fence the JSON —
          // repair strips fences, then coerces sloppy types (string scores,
          // empty-evidence pin) WITHOUT relaxing the strict schema.
          experimental_repairText: async ({ text }) => {
            const stripped = await repairZhipuJson({ text });
            const base = stripped ?? text;
            return repairEvaluationText(base) ?? stripped;
          },
          instructions: systemPrompt,
          prompt,
        });
        // H3.2: flagship-lane token accounting via the helper's log lines.
        reportUsage?.(result.usage);
        return normalizeEvaluation(result.object, rubric.id);
      },
    });
    return applyQuotaHeaders(okResponse(outcome.value, requestId, outcome.fallback ? { headers: { "x-fallback": outcome.modelId } } : undefined), quota);
  } catch (e) {
    // Thin transcripts (model found nothing quotable in ANY dimension) get a
    // distinct 422 so clients can say "add specifics and retry" instead of a
    // generic failure. Raw text is inspected server-side only, never echoed.
    const rawText = (e as { text?: unknown })?.text;
    if (typeof rawText === "string" && isThinEvaluationText(rawText)) {
      logApi(ROUTE, { requestId, status: 422, latencyMs: Math.round(performance.now() - startTime), reason: "thin_transcript" });
      return errorResponse("THIN_TRANSCRIPT", "Not enough grounded signal to evaluate — add specifics and retry", 422, requestId);
    }
    logApi(ROUTE, { requestId, status: 500, latencyMs: Math.round(performance.now() - startTime), reason: classifyUpstreamError(e) });
    return errorResponse("UPSTREAM_ERROR", "Failed to analyze interview", 500, requestId);
  }
}

/**
 * Server-side normalization (never trust model metadata):
 * - pins version + rubricId to this release,
 * - drops dimensions outside the selected rubric (unknown ids),
 * - keeps partial dimension sets valid (schema allows 1-8; UI shows what
 *   was evaluated). Missing dimensions are a quality signal for Phase 5
 *   evals, not a reason to fail the interview end.
 */
function normalizeEvaluation(raw: EvaluationV2, rubricId: string): EvaluationV2 {
  const allowed = new Set((RUBRICS[rubricId]?.dimensions ?? []).map((d) => d.id));
  return {
    ...raw,
    version: EVALUATION_VERSION,
    rubricId,
    dimensions: raw.dimensions
      .filter((d) => allowed.size === 0 || allowed.has(d.id))
      .map((d) => ({
        ...d,
        // Backfill the calibrated field names from the V2 originals so older
        // model outputs still satisfy the new report surface.
        evidence_quotes: d.evidence_quotes ?? d.evidence,
        confidence_level: d.confidence_level ?? d.confidence,
        abstention_flag: d.abstention_flag ?? (d.evidence.length === 0 ? "insufficient_evidence" as const : null),
      })),
  };
}
