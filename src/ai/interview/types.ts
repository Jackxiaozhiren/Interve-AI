// Phase 7: canonical interview-type taxonomy (12.2).
//
// Eleven entries per the product spec. Each maps to an EXISTING rubric —
// no new scoring experiences are invented here; deep type-specific tracks
// (multi-language execution, continuous whiteboard vision) are explicitly
// deferred (see PRODUCT_LOOP_REPORT). `custom` carries free text.

export interface InterviewTypeDef {
  id: string;
  name: string;
  nameZh: string;
  description: string;
  /** Rubric used for final evaluation. */
  rubricId: "behavioral-v1" | "technical-v1" | "system-design-v1" | "data-ml-v1" | "general-v1";
  needsCoding: boolean;
  needsWhiteboard: boolean;
}

export const INTERVIEW_TYPES: InterviewTypeDef[] = [
  { id: "recruiter-screen", name: "Recruiter Screen", nameZh: "HR 初筛", description: "Motivation, background fit, logistics, salary expectations.", rubricId: "general-v1", needsCoding: false, needsWhiteboard: false },
  { id: "behavioral", name: "Behavioral", nameZh: "行为面试", description: "Past-experience stories, STAR structure, ownership and impact.", rubricId: "behavioral-v1", needsCoding: false, needsWhiteboard: false },
  { id: "technical", name: "Technical Knowledge", nameZh: "技术知识", description: "Domain fundamentals, correctness, trade-offs, depth.", rubricId: "technical-v1", needsCoding: false, needsWhiteboard: false },
  { id: "coding", name: "Coding", nameZh: "编程实战", description: "Live problem solving with code, complexity, and testing.", rubricId: "technical-v1", needsCoding: true, needsWhiteboard: false },
  { id: "system-design", name: "System Design", nameZh: "系统设计", description: "Architecture, scalability, reliability, trade-offs on the whiteboard.", rubricId: "system-design-v1", needsCoding: false, needsWhiteboard: true },
  { id: "data-ml", name: "Data / ML", nameZh: "数据与机器学习", description: "Framing, data assumptions, modeling, evaluation, deployment.", rubricId: "data-ml-v1", needsCoding: false, needsWhiteboard: false },
  { id: "product-case", name: "Product Case", nameZh: "产品案例", description: "Ambiguous product problems, metrics, prioritization.", rubricId: "general-v1", needsCoding: false, needsWhiteboard: false },
  { id: "business-case", name: "Business Case", nameZh: "商业案例", description: "Market sizing, strategy, structured business reasoning.", rubricId: "general-v1", needsCoding: false, needsWhiteboard: false },
  { id: "salary-negotiation", name: "Salary Negotiation", nameZh: "薪资谈判", description: "Offers, trade-offs, and negotiation practice.", rubricId: "general-v1", needsCoding: false, needsWhiteboard: false },
  { id: "leadership", name: "Leadership", nameZh: "领导力", description: "Leading through ambiguity, conflict, and ownership at scope.", rubricId: "behavioral-v1", needsCoding: false, needsWhiteboard: false },
  { id: "custom", name: "Custom", nameZh: "自定义", description: "Free-form focus described by the candidate.", rubricId: "general-v1", needsCoding: false, needsWhiteboard: false },
];

export const INTERVIEW_TYPE_VERSION = "1.0.0";

/**
 * Route A focus (2026-11-30): four high-value tracks for North-American tech
 * and graduate applicants. These are the ONLY tracks surfaced in onboarding;
 * the eleven `INTERVIEW_TYPES` above stay as the storage/rubric compatibility
 * map so historical sessions and reports keep resolving to the same rubric.
 */
export interface InterviewTrack {
  id: "ds-strategy" | "ml-ai-systems" | "quant-stats" | "swe-grad";
  name: string;
  nameZh: string;
  description: string;
  /** Canonical type used when the candidate starts this track. */
  defaultTypeId: string;
  /** Legacy type ids kept resolvable for old sessions and case tagging. */
  typeIds: string[];
  needsCoding: boolean;
  needsWhiteboard: boolean;
}

export const INTERVIEW_TRACKS: InterviewTrack[] = [
  {
    id: "ds-strategy",
    name: "Data Science & Product Analytics / Strategy",
    nameZh: "数据科学与产品策略",
    description: "Metric moves, A/B design, correlation-vs-causal traps, SQL/Python follow-ups.",
    defaultTypeId: "data-ml",
    typeIds: ["data-ml", "product-case", "business-case"],
    needsCoding: true,
    needsWhiteboard: false,
  },
  {
    id: "ml-ai-systems",
    name: "Machine Learning & AI Systems",
    nameZh: "机器学习与 AI 系统",
    description: "ML coding, LLM/agent system design on the whiteboard, offline/online evaluation trade-offs.",
    defaultTypeId: "system-design",
    typeIds: ["data-ml", "system-design", "technical", "coding"],
    needsCoding: true,
    needsWhiteboard: true,
  },
  {
    id: "quant-stats",
    name: "Quant & Statistical Modeling",
    nameZh: "量化与统计建模",
    description: "Probability intuition, hypothesis testing, risk measures and portfolio constraints.",
    defaultTypeId: "data-ml",
    typeIds: ["data-ml", "technical"],
    needsCoding: true,
    needsWhiteboard: true,
  },
  {
    id: "swe-grad",
    name: "US Tech SWE & Grad School Admission Mock",
    nameZh: "北美 SWE 与美研申请模拟",
    description: "Algorithm coding, system design and bilingual debriefs for US tech/grad interviews.",
    defaultTypeId: "coding",
    typeIds: ["coding", "system-design", "technical", "behavioral"],
    needsCoding: true,
    needsWhiteboard: true,
  },
];

export const INTERVIEW_TRACK_VERSION = "1.0.0";

export function getInterviewTrack(id?: string): InterviewTrack | undefined {
  return INTERVIEW_TRACKS.find((t) => t.id === id);
}

export function getInterviewType(id?: string): InterviewTypeDef {
  return INTERVIEW_TYPES.find((t) => t.id === id) ?? INTERVIEW_TYPES[0];
}
