#!/usr/bin/env node
/**
 * Validates the community-contributable case bank and calibrated rubrics.
 *
 * The JSON Schema files in content/schema are the human-facing contract; this
 * script enforces the same constraints at CI time with the zod runtime already
 * shipped by the product, so contributing a case cannot add a dependency.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TRACKS = ["ds-strategy", "ml-ai-systems", "quant-stats", "swe-grad"];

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
  rubricId: z.enum(TRACKS),
  evidenceExpectations: z.array(z.string().min(10)).min(2),
  bilingual: z.object({ en: z.string().min(20), zh: z.string().min(20) }).strict(),
  tables: z.array(TableSchema).max(4).optional(),
  codeChallenge: CodeChallengeSchema.optional(),
}).strict();

const AnchorSchema = z.object({
  level: z.number().int().min(1).max(5),
  label: z.string().min(1),
  description: z.string().min(15),
}).strict();

const RubricSchema = z.object({
  id: z.enum(TRACKS),
  version: z.literal("2.1.0"),
  track: z.enum(TRACKS),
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

function readJson(rel) {
  return JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));
}

function filesIn(dir) {
  return readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith(".json")).sort();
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
  cases.push(parsed.data);
  if (parsed.data.slug !== parsed.data.id) errors.push(`${rel}: slug must equal id`);
  if (parsed.data.rubricId !== parsed.data.track) errors.push(`${rel}: rubricId must match track`);
  if ((parsed.data.track === "ml-ai-systems" || parsed.data.track === "swe-grad") &&
      (!parsed.data.tools.monaco || !parsed.data.tools.tldraw)) {
    errors.push(`${rel}: ML/SWE cases must link both Monaco and tldraw`);
  }
  const challenge = parsed.data.codeChallenge;
  if (challenge?.language === "sql") {
    if (!parsed.data.tables?.some((t) => t.name === challenge.table)) {
      errors.push(`${rel}: SQL codeChallenge.table must match a declared sample table`);
    }
    if (!challenge.expected) errors.push(`${rel}: SQL codeChallenge must declare expected rows`);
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

const caseIds = cases.map((c) => c.id);
if (new Set(caseIds).size !== caseIds.length) errors.push("case ids must be unique");
const slugs = cases.map((c) => c.slug);
if (new Set(slugs).size !== slugs.length) errors.push("case slugs must be unique");
for (const track of TRACKS) {
  const count = cases.filter((c) => c.track === track).length;
  if (count !== 13) errors.push(`${track}: expected 13 benchmark cases, found ${count}`);
  if (!rubrics.some((r) => r.id === track)) errors.push(`${track}: missing calibrated rubric`);
}

// The schema documents must stay parseable so contributors can find the contract.
for (const rel of ["content/schema/case.schema.json", "content/schema/rubric.schema.json"]) {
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
console.log(`content OK: ${cases.length} cases / ${rubrics.length} rubrics / ${TRACKS.length} tracks`);
