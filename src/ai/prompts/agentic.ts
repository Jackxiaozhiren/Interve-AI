/**
 * Evaluation rules for the AI-assisted (Agentic) interview mode.
 *
 * Appended to the system prompt only when the session actually had an assistant,
 * in the same way the behavioral rubric appends its STAR requirement. The
 * dimension's anchors already live in the rubric rendering; this block adds the
 * two things the model cannot infer: what the audit log *is*, and where its
 * evidence quotes may legally come from.
 */
export const AGENTIC_EVALUATION_RULES = `

AGENTIC MODE (binding — this session was run in the 2026 AI-assisted format):
- The candidate had an in-room "Interview Copilot": a controlled simulator whose answers are stable but were seeded with at least one engineering/statistics defect for curated cases. The candidate was told the assistant may be wrong, never told where.
- You are scoring an additional dimension, ai_collaboration_and_audit. Score it ONLY from (a) the measured signals in the COPILOT AUDIT artifact and (b) the candidate's own prompt/note lines inside it.
- Evidence for ai_collaboration_and_audit MUST be verbatim candidate-authored text: a prompt= or note= line from the audit log, or a sentence from the transcript. Never quote the assistant's reply as if the candidate said it, and never invent a quote.
- The measured signals are measurements, not verdicts. "inserted=yes" is not misconduct; "copied verbatim=yes" is only decisive when the final artifact still contains the defect. Do not penalise using the assistant, and do not reward refusing it.
- If the signals say no curated trap exists for this case, evaluate process only (decomposition, running, independent verification) and say so in the rationale; do not assert trap identification either way.
- A high anchor requires demonstrated verification: an independent recomputation, a changed grain or window, a control comparison, or an explicitly recorded check. Fluency, speed, or a confident final number never earn this dimension.`;
