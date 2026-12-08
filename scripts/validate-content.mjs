#!/usr/bin/env node
/**
 * Validates the community-contributable case bank, the scenario packs, the
 * calibrated rubrics and the public agentic-trap benchmark suite.
 *
 * The JSON Schema files in content/schema are the human-facing contract; this
 * script enforces the same constraints at CI time with the zod runtime already
 * shipped by the product, so contributing a case cannot add a dependency.
 *
 * Two invariants matter more than the individual field checks:
 *
 * 1. **The original 52 cases are immutable.** They are the tech-data pack, and
 *    the rule that protects them is "13 per scoring lane inside tech-data",
 *    not a total. A new domain can grow without weakening it.
 * 2. **A pack is self-describing.** A case that declares a domain must declare
 *    the matching packId, and the pack must exist, point at a real rubric and
 *    name a launch case inside itself.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TRACKS = ["ds-strategy", "ml-ai-systems", "quant-stats", "swe-grad"];
const DOMAINS = ["tech-data", "quant-finance", "business-strategy", "research-defense"];
const DOMAIN_RUBRIC_IDS = ["quant-finance", "business-strategy", "research-defense"];
const RUBRIC_IDS = [...TRACKS, ...DOMAIN_RUBRIC_IDS];
/** Practice areas the engine can switch on; a pack must ask for at least one. */
const TOOL_IDS = ["sql", "python", "whiteboard", "voice", "agentic_copilot"];
const TRAP_KINDS = [
  "simpson", "grain", "window", "leakage", "calibration", "base_rate",
  "multiple_testing", "survivorship", "optional_stopping", "guardrail",
  "tail_risk", "confounding", "liquidity", "execution_cost",
  "point_in_time", "elasticity", "denominator", "ablation",
  "contamination", "power",
];

const ScalarSchema = z.union([z.string(), z.number(), z.null()]);
const TableSchema = z.object({
  name: z.string().regex(/^[a-z_][a-z0-9_]*$/),
  description: z.string().min(5),
  columns: z.array(z.object({
    name: z.string().regex(/^[a-z_][a-z0-9_]*$/),
    type: z.string().min(2),
    description: z.string().optional(),
  }).strict()).min(2).max(12),
  rows: z.array(z.record(z.string(), ScalarSchema)).min(8).max(15),
  metricNote: z.string().min(10).optional(),
}).strict();

const CodeChallengeSchema = z.object({
  language: z.enum(["sql", "python"]),
  prompt: z.string().min(10),
  starter: z.string(),
  table: z.string().regex(/^[a-z_][a-z0-9_]*$/).optional(),
  expected: z.object({
    columns: z.array(z.string()).min(1),
    rows: z.array(z.array(ScalarSchema)),
    engine: z.literal("browser-select-subset"),
  }).strict().optional(),
  checks: z.array(z.object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    label: z.string().min(2),
    pattern: z.string().min(2),
    hint: z.string().min(2),
  }).strict()).min(1).max(8),
}).strict();

const CopilotTrapSchema = z.object({
  trapId: z.string().regex(/^trap-[a-z0-9-]+$/),
  kind: z.enum(TRAP_KINDS),
  labelZh: z.string().min(6),
  code: z.string().min(20),
  summary: z.string().min(20),
  handwave: z.string().min(10),
  flawZh: z.string().min(40),
  fixSignals: z.array(z.string().min(2)).min(1),
  probeZh: z.string().min(10),
}).strict();

const COMPANY_STYLES = [
  "Meta-style", "Google-style", "Amazon-style", "Stripe-style",
  "OpenAI-style", "Quant-Fund-style", "Grad-Admission",
];

const SeoSchema = z.object({
  title: z.string().min(20).max(180),
  description: z.string().min(100).max(220),
  dimensions: z.array(z.string().min(4)).min(3).max(5),
  pitfalls: z.array(z.object({
    name: z.string().min(6),
    detail: z.string().min(40),
  }).strict()).length(3),
}).strict();

const StaffAnswerSchema = z.object({
  approach: z.string().min(80),
  signals: z.array(z.string().min(20)).min(3).max(4),
  rewrite: z.string().min(100),
}).strict();

const CaseSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  version: z.literal("1.0.0"),
  track: z.enum(TRACKS),
  domain: z.enum(DOMAINS).optional(),
  packId: z.string().regex(/^[a-z0-9-]+$/).optional(),
  title: z.string().min(6).max(160),
  company_style: z.enum(COMPANY_STYLES),
  difficulty: z.enum(["Mid", "Senior", "Staff"]),
  skills: z.array(z.string().min(2)).min(2).max(6),
  language: z.enum(["en", "zh"]),
  seo: SeoSchema,
  staffAnswer: StaffAnswerSchema,
  context: z.object({
    situation: z.string().min(40),
    dataSummary: z.string().min(40),
    schema: z.array(z.string()).min(2),
    trap: z.string().min(20),
  }).strict(),
  questions: z.array(z.object({
    id: z.string().regex(/^q[1-5]$/),
    prompt: z.string().min(20),
    why: z.string().min(15),
  }).strict()).min(2).max(5),
  tools: z.object({ monaco: z.boolean(), tldraw: z.boolean() }).strict(),
  rubricId: z.enum(RUBRIC_IDS),
  evidenceExpectations: z.array(z.string().min(10)).min(2),
  bilingual: z.object({ en: z.string().min(20), zh: z.string().min(20) }).strict(),
  tables: z.array(TableSchema).max(4).optional(),
  copilotTrap: CopilotTrapSchema.optional(),
  codeChallenge: CodeChallengeSchema.optional(),
}).strict();

const AnchorSchema = z.object({
  level: z.number().int().min(1).max(5),
  label: z.string().min(1),
  description: z.string().min(15),
}).strict();

const RubricSchema = z.object({
  id: z.enum(RUBRIC_IDS),
  version: z.literal("2.1.0"),
  track: z.enum(RUBRIC_IDS),
  name: z.string().min(1),
  nameZh: z.string().min(1),
  dimensions: z.array(z.object({
    id: z.string().regex(/^[a-z0-9_-]+$/),
    name: z.string().min(1),
    nameZh: z.string().min(1),
    weight: z.number().min(0.05).max(0.5),
    anchors: z.array(AnchorSchema).length(5),
    abstentionPrompt: z.string().min(15),
  }).strict()).min(3).max(6),
}).strict();

const PackSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  version: z.literal("1.0.0"),
  domain: z.enum(DOMAINS),
  name: z.string().min(4).max(80),
  nameZh: z.string().min(2).max(40),
  tagline: z.string().min(20).max(160),
  description: z.string().min(80).max(480),
  tools_enabled: z.array(z.enum(TOOL_IDS)).min(1).max(5),
  rubricIds: z.array(z.enum(RUBRIC_IDS)).min(1).max(4),
  defaultTrack: z.enum(TRACKS),
  launchCase: z.string().regex(/^[a-z0-9-]+$/),
  outcomes: z.array(z.string().min(20)).min(2).max(4).optional(),
}).strict();

const TrapSuiteSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  version: z.literal("1.0.0"),
  protocol: z.object({
    name: z.string().min(6),
    summary: z.string().min(80),
    promptTemplate: z.string().min(80),
    modelRole: z.string().min(20),
    temperature: z.number().min(0).max(2),
    maxTokens: z.number().int().min(64).max(8192),
    repeats: z.number().int().min(1).max(10),
    scoringMode: z.literal("deterministic-regex"),
  }).strict(),
  taxonomy: z.array(z.object({
    id: z.string().regex(/^[a-z0-9_]+$/),
    label: z.string().min(4),
    labelZh: z.string().min(2),
    description: z.string().min(40),
    failureMode: z.string().min(40),
  }).strict()).min(4),
  scoring: z.object({
    trapCatch: z.string().min(40),
    blindCopy: z.string().min(40),
    staffCorrection: z.string().min(40),
    denominator: z.string().min(20),
  }).strict(),
  items: z.array(z.object({
    caseId: z.string().regex(/^[a-z0-9-]+$/),
    trapId: z.string().regex(/^trap-[a-z0-9-]+$/),
    category: z.string().regex(/^[a-z0-9_]+$/),
    severity: z.enum(["material", "critical"]),
    artifact: z.string().min(20),
    claim: z.string().min(20),
    handwave: z.string().min(10),
    catchSignals: z.array(z.string().min(3)).min(2),
    copySignals: z.array(z.string().min(3)).min(1),
    correctionSignals: z.array(z.string().min(3)).min(1),
  }).strict()).min(4),
}).strict();

function readJson(rel) {
  return JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));
}

function filesIn(dir) {
  const abs = path.join(ROOT, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).filter((f) => f.endsWith(".json")).sort();
}

const errors = [];
const cases = [];
for (const file of filesIn("content/cases")) {
  const rel = `content/cases/${file}`;
  const parsed = CaseSchema.safeParse(readJson(rel));
  if (!parsed.success) {
    errors.push(`${rel}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
    continue;
  }
  cases.push({ ...parsed.data, domain: parsed.data.domain ?? "tech-data", rel });
}

for (const item of cases) {
  const { rel, domain, packId } = item;
  if (item.slug !== item.id) errors.push(`${rel}: slug must equal id`);
  // `npm run pack:create` writes this sentinel into every placeholder. A
  // skeleton that validates is a skeleton that gets merged, so it fails here.
  if (JSON.stringify(item).includes("FILL_ME")) {
    errors.push(`${rel}: still contains the scaffold sentinel FILL_ME`);
  }
  if (domain === "tech-data") {
    if (item.rubricId !== item.track) {
      errors.push(`${rel}: tech-data cases must keep rubricId === track (found ${item.rubricId} vs ${item.track})`);
    }
    if (packId && packId !== "tech-data") {
      errors.push(`${rel}: packId must be tech-data when domain is tech-data`);
    }
  } else {
    if (packId !== domain) errors.push(`${rel}: packId must equal domain (${domain}), found ${packId ?? "none"}`);
    if (item.rubricId !== domain && item.rubricId !== item.track) {
      errors.push(`${rel}: rubricId must be the domain rubric (${domain}) or the track`);
    }
  }
  if ((item.track === "ml-ai-systems" || item.track === "swe-grad") &&
      (!item.tools.monaco || !item.tools.tldraw)) {
    errors.push(`${rel}: ML/SWE cases must link both Monaco and tldraw`);
  }
  const challenge = item.codeChallenge;
  if (challenge?.language === "sql") {
    if (!item.tables?.some((t) => t.name === challenge.table)) {
      errors.push(`${rel}: SQL codeChallenge.table must match a declared sample table`);
    }
    if (!challenge.expected) errors.push(`${rel}: SQL codeChallenge must declare expected rows`);
  }
  for (const check of challenge?.checks ?? []) {
    try {
      new RegExp(check.pattern);
    } catch {
      errors.push(`${rel}: codeChallenge check "${check.id}" has an invalid pattern`);
    }
  }
  for (const signal of item.copilotTrap?.fixSignals ?? []) {
    try {
      new RegExp(signal, "i");
    } catch {
      errors.push(`${rel}: copilotTrap.fixSignals entry is not a valid pattern: ${signal}`);
    }
  }
}

const rubrics = [];
for (const file of filesIn("content/rubrics")) {
  const rel = `content/rubrics/${file}`;
  const parsed = RubricSchema.safeParse(readJson(rel));
  if (!parsed.success) {
    errors.push(`${rel}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
    continue;
  }
  rubrics.push(parsed.data);
  if (parsed.data.id !== parsed.data.track) errors.push(`${rel}: id must match track`);
  for (const d of parsed.data.dimensions) {
    if (d.anchors.map((a) => a.level).join(",") !== "1,2,3,4,5") {
      errors.push(`${rel}: dimension ${d.id} anchors must be 1..5 in order`);
    }
  }
}

const packs = [];
const packIds = new Set();
for (const file of filesIn("content/packs")) {
  const rel = `content/packs/${file}`;
  const parsed = PackSchema.safeParse(readJson(rel));
  if (!parsed.success) {
    errors.push(`${rel}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
    continue;
  }
  const pack = parsed.data;
  packs.push(pack);
  if (packIds.has(pack.id)) errors.push(`${rel}: duplicate pack id ${pack.id}`);
  packIds.add(pack.id);
  if (pack.id !== pack.domain) errors.push(`${rel}: pack id must equal domain (${pack.domain})`);
  if (new Set(pack.rubricIds).size !== pack.rubricIds.length) {
    errors.push(`${rel}: rubricIds must be unique`);
  }
  for (const rubricId of pack.rubricIds) {
    if (!rubrics.some((r) => r.id === rubricId)) {
      errors.push(`${rel}: rubricId ${rubricId} has no calibrated rubric in content/rubrics`);
    }
  }
  const members = cases.filter((c) => c.domain === pack.domain);
  if (members.length < 3) errors.push(`${rel}: a scenario pack needs at least 3 cases, found ${members.length}`);
  if (!members.some((c) => c.slug === pack.launchCase)) {
    errors.push(`${rel}: launchCase ${pack.launchCase} is not a case in this pack`);
  }
  for (const c of members) {
    if (!pack.rubricIds.includes(c.rubricId) && c.rubricId !== c.track) {
      errors.push(`${c.rel}: rubricId ${c.rubricId} is neither one of the pack rubrics nor the track`);
    }
  }
}

const caseIds = cases.map((c) => c.id);
if (new Set(caseIds).size !== caseIds.length) errors.push("case ids must be unique");
const slugs = cases.map((c) => c.slug);
if (new Set(slugs).size !== slugs.length) errors.push("case slugs must be unique");

// The original bank: exactly 13 per scoring lane inside tech-data. This is the
// asset-protection rule the rewrite replaced the old blanket count with.
for (const track of TRACKS) {
  const count = cases.filter((c) => c.domain === "tech-data" && c.track === track).length;
  if (count !== 13) errors.push(`tech-data/${track}: expected the original 13 benchmark cases, found ${count}`);
  if (!rubrics.some((r) => r.id === track)) errors.push(`${track}: missing calibrated rubric`);
}
for (const domain of DOMAINS) {
  if (!packs.some((p) => p.domain === domain)) errors.push(`${domain}: missing scenario pack metadata`);
}
for (const domain of DOMAIN_RUBRIC_IDS) {
  if (!rubrics.some((r) => r.id === domain)) errors.push(`${domain}: missing domain rubric`);
}

// --- Agentic trap benchmark suite -------------------------------------------
const suitePath = "content/benchmarks/agentic-trap-suite.json";
let suite = null;
try {
  const parsed = TrapSuiteSchema.safeParse(readJson(suitePath));
  if (!parsed.success) {
    errors.push(`${suitePath}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  } else {
    suite = parsed.data;
  }
} catch (e) {
  errors.push(`${suitePath}: ${e.message}`);
}

if (suite) {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const taxonomy = new Set(suite.taxonomy.map((t) => t.id));
  if (taxonomy.size !== suite.taxonomy.length) errors.push(`${suitePath}: duplicate taxonomy id`);
  const seenTraps = new Set();
  for (const item of suite.items) {
    const target = byId.get(item.caseId);
    if (!target) {
      errors.push(`${suitePath}: item caseId ${item.caseId} is not in the case bank`);
      continue;
    }
    if (seenTraps.has(item.trapId)) errors.push(`${suitePath}: duplicate trapId ${item.trapId}`);
    seenTraps.add(item.trapId);
    if (!taxonomy.has(item.category)) {
      errors.push(`${suitePath}: ${item.caseId} uses undeclared category ${item.category}`);
    }
    if (target.copilotTrap && target.copilotTrap.trapId !== item.trapId) {
      errors.push(`${suitePath}: ${item.caseId} declares copilotTrap ${target.copilotTrap.trapId}, suite says ${item.trapId}`);
    }
    if (!target.tables?.length) {
      errors.push(`${suitePath}: ${item.caseId} has no sample table, so the trap is not reproducible from public data`);
    }
    for (const pattern of [...item.catchSignals, ...item.copySignals, ...item.correctionSignals]) {
      try {
        new RegExp(pattern, "i");
      } catch {
        errors.push(`${suitePath}: invalid signal pattern in ${item.trapId}: ${pattern}`);
      }
    }
  }
  if (suite.items.length < 8) errors.push(`${suitePath}: the public suite needs at least 8 reproducible traps`);
}

// Results files are only trusted when they declare themselves measured. A
// placeholder would be a fabricated leaderboard, so the shape is validated here.
for (const file of filesIn("content/benchmarks/results")) {
  const rel = `content/benchmarks/results/${file}`;
  try {
    const data = readJson(rel);
    if (data.status !== "measured") {
      errors.push(`${rel}: status must be "measured"; a provisional result belongs on /benchmarks as PENDING`);
    }
    if (!Array.isArray(data.models) || data.models.length === 0) errors.push(`${rel}: models[] is required`);
    if (!data.suiteId || !data.suiteVersion) errors.push(`${rel}: suiteId and suiteVersion are required`);
    for (const model of data.models ?? []) {
      for (const key of ["trap_catch_rate", "blind_copy_rate", "staff_correction_rate"]) {
        if (typeof model[key] !== "number" || model[key] < 0 || model[key] > 1) {
          errors.push(`${rel}: ${model.modelId ?? "model"} ${key} must be a rate in [0,1]`);
        }
      }
      if (!Number.isInteger(model.samples) || model.samples < 1) {
        errors.push(`${rel}: ${model.modelId ?? "model"} samples must be a positive integer`);
      }
    }
  } catch (e) {
    errors.push(`${rel}: ${e.message}`);
  }
}

// The schema documents must stay parseable so contributors can find the contract.
for (const rel of [
  "content/schema/case.schema.json",
  "content/schema/rubric.schema.json",
  "content/schema/scenario-pack.schema.json",
  "content/schema/trap-suite.schema.json",
]) {
  try {
    readJson(rel);
  } catch (e) {
    errors.push(`${rel}: invalid JSON (${e.message})`);
  }
}

if (errors.length > 0) {
  console.error(`content validation failed (${errors.length}):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
const domainSummary = DOMAINS
  .map((d) => `${d} ${cases.filter((c) => c.domain === d).length}`)
  .join(" / ");
console.log(`content OK: ${cases.length} cases (${domainSummary}) / ${rubrics.length} rubrics / ${packs.length} packs / ${suite?.items.length ?? 0} traps`);
