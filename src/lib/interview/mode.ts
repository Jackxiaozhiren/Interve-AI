/**
 * The interview mode is a URL-level product decision, not a preference:
 * `classic` (no assistant) and `agentic` (AI-assisted, 2026 big-tech loop).
 *
 * It lives in its own module because four surfaces need the same parse —
 * /setup writes it, the room reads it, settlement sends it, the report renders
 * it — and a second spelling of the string is a second source of truth.
 */
export const INTERVIEW_MODES = ["classic", "agentic"] as const;

export type InterviewMode = (typeof INTERVIEW_MODES)[number];

export function parseInterviewMode(value: string | null | undefined): InterviewMode {
  return value === "agentic" ? "agentic" : "classic";
}

export const INTERVIEW_MODE_META: Record<
  InterviewMode,
  { label: string; labelZh: string; description: string; descriptionZh: string }
> = {
  classic: {
    label: "Classic (No AI)",
    labelZh: "经典模式（无 AI）",
    description: "You work unaided, as in a traditional loop.",
    descriptionZh: "全程独立作答，不提供任何助手，对应传统面试流程。",
  },
  agentic: {
    label: "Agentic (AI-Assisted · 2026 Big Tech Style)",
    labelZh: "Agentic 模式（允许使用 AI 助手）",
    description: "An in-room Copilot is available; your audit of its output is scored.",
    descriptionZh: "内置 Interview Copilot 可随时提问；评分会考察你如何拆解问题、识别并修正它给出的错误。",
  },
};
