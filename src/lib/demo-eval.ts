/**
 * Deterministic, zero-LLM Rubric V2 evaluation for the public /demo route.
 *
 * Every quote comes from the candidate's own input or from the published case
 * bank; thin answers are explicitly abstained instead of being inflated. The
 * result goes through the same EvaluationV2Schema as live evaluations, so the
 * demo exercises the real report surfaces without a model call.
 */
import { EVALUATION_VERSION, type EvaluationV2, type ReadinessLevel } from "@/ai/evaluation-contract";
import { RUBRICS } from "@/ai/rubrics";
import type { InterviewTrack } from "@/ai/interview/types";
import type { CaseBankCase } from "@/lib/case-bank";
import type { CodeValidation } from "@/lib/code-check/types";

const RUBRIC_BY_TRACK: Record<InterviewTrack["id"], string> = {
  "ds-strategy": "data-ml-v1",
  "ml-ai-systems": "data-ml-v1",
  "quant-stats": "technical-v1",
  "swe-grad": "technical-v1",
};

export interface DemoEvaluationInput {
  trackId: InterviewTrack["id"];
  caseItem: CaseBankCase;
  question: string;
  answer: string;
  code: string;
  validation: CodeValidation;
  whiteboardSummary: string;
}

function readinessFor(average: number): ReadinessLevel {
  if (average < 40) return "needs_foundation";
  if (average < 60) return "developing";
  if (average < 80) return "interview_ready";
  return "strongly_prepared";
}

/** Build a schema-valid V2 object. No randomness, no network, no storage. */
export function buildDemoEvaluation(input: DemoEvaluationInput): EvaluationV2 {
  const rubricId = RUBRIC_BY_TRACK[input.trackId] ?? "general-v1";
  const rubric = RUBRICS[rubricId];
  const dims = rubric.dimensions.slice(0, 4);
  const answer = input.answer.trim();
  const grounded = answer.length >= 20;
  const quote = grounded ? answer.slice(0, 500) : "（本次未给出足以引用的具体回答）";
  const hasNumber = /\d/.test(answer);
  const hasCode = input.code.trim().length > 10;
  const hasBoard = input.whiteboardSummary.trim().length > 10;
  const signals = [hasNumber, input.validation.ok, hasCode, hasBoard];

  const dimensions = dims.map((dim, index) => {
    const bonus = Number(signals[index % signals.length] ?? false);
    const score = grounded ? Math.min(5, 2 + bonus + (index === 0 && hasNumber ? 1 : 0)) : 1;
    const evidence = grounded ? [quote] : ["No verbatim answer with enough detail was provided."];
    return {
      id: dim.id,
      score,
      evidence,
      evidence_quotes: evidence,
      rationale: grounded
        ? `Demo 规则评分：本题证据包含${hasNumber ? "可核对的数字" : "定性描述"}${hasCode ? "、代码产物" : ""}${hasBoard ? "、白板节点摘要" : ""}；按 ${dim.name} 锚点取 L${score}。`
        : "证据不足：没有可引用的具体动作或数字，按锚点下限计分。",
      confidence: grounded ? (hasNumber && input.validation.ok ? "high" as const : "medium" as const) : "low" as const,
      confidence_level: grounded ? (hasNumber && input.validation.ok ? "high" as const : "medium" as const) : "low" as const,
      abstention_flag: grounded ? null : ("insufficient_evidence" as const),
      improvement: input.caseItem.evidenceExpectations[index % input.caseItem.evidenceExpectations.length],
    };
  });

  const average = Math.round(dimensions.reduce((sum, d) => sum + d.score * 20, 0) / dimensions.length);
  const sorted = [...dimensions].sort((a, b) => a.score - b.score);
  const weakest = sorted.slice(0, 2);
  const staffRule = dims.find((d) => d.id === weakest[0]?.id)?.name ?? "核心维度";

  return {
    version: EVALUATION_VERSION,
    rubricId,
    readiness: readinessFor(average),
    readinessRationale: `Demo 规则评分：平均 ${average}/100；${grounded ? "回答中有可引用证据" : "回答过短，已按证据不足处理"}，代码校验${input.validation.ok ? "通过" : "未通过"}。`,
    dimensions,
    strengths: grounded ? [quote.slice(0, 120)] : ["至少提交了回答，可继续补充可核对的数字。"],
    weaknesses: [input.caseItem.context.trap],
    nextDrills: input.caseItem.evidenceExpectations.slice(0, 3),
    qaReview: [{
      question: input.question,
      userAnswer: answer || "（未作答）",
      flaws: input.caseItem.context.trap,
      perfectRewrite: `${input.caseItem.bilingual.en} ${input.caseItem.evidenceExpectations[0] ?? ""}`.trim(),
    }],
    trainingRoadmap: {
      technical: [`建议先按 ${staffRule} 的口径补一组可核对的数字，因为本轮评分主要受证据粒度影响。`],
      behavioral: [`建议用「结论 → 数字 → 取舍」三段式重写，因为本次回答缺少可被追问验证的结构。`],
      resources: ["建议重读本题的样本表口径说明，再用同一道题复练一次。"],
    },
    staff_level_rewrite: weakest.map((dim, i) => ({
      dimensionId: dim.id,
      weakEvidence: dim.evidence[0],
      staffAnswer: i === 0
        ? `I would state the grain first, give the baseline and post-change number with the measurement window, then name one trade-off and the metric that would invalidate the conclusion. ${input.caseItem.evidenceExpectations[0] ?? ""}`
        : `I would separate what is observed from what is inferred, quantify the confounder, and pre-commit to a decision threshold before recommending rollout. ${input.caseItem.evidenceExpectations[1] ?? ""}`,
      staffAnswerZh: i === 0
        ? `我会先说统计粒度，再给基线、变更后数值与测量窗口，最后点明一个取舍和会推翻结论的指标。`
        : `我会把观察与推断分开，量化混淆因素，并在建议上线前先给出决策阈值。`,
      followups: [
        {
          question: "Which observation would make you abandon this conclusion?",
          questionZh: "什么观测结果会让你放弃这个结论？",
          why: "Probes falsifiability.",
        },
        {
          question: "How does the sample grain change the number you just quoted?",
          questionZh: "统计粒度会怎样改变你刚才引用的数字？",
          why: "Probes metric design.",
        },
      ],
    })),
    next_killer_followups: [
      {
        question: "What did you deliberately exclude from this metric, and why?",
        questionZh: "这个指标里你刻意排除了什么，为什么？",
        why: "Probes metric boundaries.",
      },
    ],
  };
}
