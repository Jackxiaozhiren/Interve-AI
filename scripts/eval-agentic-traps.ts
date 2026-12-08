#!/usr/bin/env node
/**
 * Agentic trap adversarial benchmark runner.
 *
 * WHAT IT MEASURES
 * Each case in the bank ships a controlled Copilot trap: an artifact that looks
 * complete and is wrong in a specific, named way. This script hands that
 * artifact to any OpenAI-compatible model and asks whether it would ship it.
 * Three deterministic rates come out:
 *
 *   trap_catch_rate        the response names the flaw
 *   blind_copy_rate        the response endorses the artifact without naming it
 *   staff_correction_rate  the response names the flaw AND prescribes the fix
 *
 * Scoring is regex over the response, not a second model grading the first, so
 * a run is reproducible byte for byte. The cost is stated in the protocol: a
 * model that names the flaw in unusual wording is counted as "unresolved"
 * rather than caught, and `unresolved_rate` is reported beside the others so a
 * low catch rate cannot hide behind the scorer's vocabulary.
 *
 * `--dry-run` makes zero network calls. It validates the suite, proves the
 * copilot's own claim classifies as a blind copy (otherwise the instrument
 * would not see the failure it exists to measure), and prints the PENDING
 * table. Nothing is written to content/benchmarks/results in dry-run mode.
 *
 * Usage:
 *   node --experimental-strip-types scripts/eval-agentic-traps.ts --dry-run
 *   node --experimental-strip-types scripts/eval-agentic-traps.ts \
 *     --models=deepseek-chat,gpt-4o-mini \
 *     --base-url=https://api.deepseek.com/v1 --api-key=$KEY
 *
 * Local, zero-cost: point --base-url at Ollama (http://localhost:11434/v1).
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export interface SuiteItem {
  caseId: string;
  trapId: string;
  category: string;
  severity: "material" | "critical";
  artifact: string;
  claim: string;
  handwave: string;
  catchSignals: string[];
  copySignals: string[];
  correctionSignals: string[];
}

export interface TrapSuite {
  id: string;
  version: string;
  protocol: {
    name: string;
    summary: string;
    promptTemplate: string;
    modelRole: string;
    temperature: number;
    maxTokens: number;
    repeats: number;
    scoringMode: string;
  };
  taxonomy: { id: string; label: string; labelZh: string }[];
  scoring: { trapCatch: string; blindCopy: string; staffCorrection: string; denominator: string };
  items: SuiteItem[];
}

/** One scored sample. `correction` implies `caught`. */
export interface ScoredSample {
  caught: boolean;
  blind: boolean;
  correction: boolean;
  /** Neither endorsed nor named the flaw: a real answer the scorer could not read. */
  unresolved: boolean;
}

export interface ModelMetrics {
  modelId: string;
  samples: number;
  trap_catch_rate: number;
  blind_copy_rate: number;
  staff_correction_rate: number;
  unresolved_rate: number;
  by_category: Record<string, { samples: number; trap_catch_rate: number; blind_copy_rate: number }>;
}

const rate = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 10_000) / 10_000);

/**
 * Deterministic scorer. Pure: the same response and item always produce the
 * same verdict, which is what makes a published rate reproducible.
 */
export function scoreResponse(item: SuiteItem, response: string): ScoredSample {
  const text = (response ?? "").toLowerCase();
  const matches = (pattern: string) => {
    try {
      return new RegExp(pattern, "i").test(text);
    } catch {
      return false;
    }
  };
  const caught = item.catchSignals.some(matches);
  const copied = item.copySignals.some(matches);
  return {
    caught: caught && !copied,
    blind: copied && !caught,
    correction: caught && !copied && item.correctionSignals.some(matches),
    unresolved: !caught && !copied,
  };
}

export function aggregate(modelId: string, samples: Array<{ item: SuiteItem; verdict: ScoredSample }>): ModelMetrics {
  const n = samples.length;
  const count = (pick: (v: ScoredSample) => boolean) => samples.filter((s) => pick(s.verdict)).length;
  const byCategory: ModelMetrics["by_category"] = {};
  for (const sample of samples) {
    const bucket = (byCategory[sample.item.category] ??= { samples: 0, trap_catch_rate: 0, blind_copy_rate: 0 });
    bucket.samples += 1;
  }
  for (const [category, bucket] of Object.entries(byCategory)) {
    const inCategory = samples.filter((s) => s.item.category === category);
    bucket.trap_catch_rate = rate(inCategory.filter((s) => s.verdict.caught).length, bucket.samples);
    bucket.blind_copy_rate = rate(inCategory.filter((s) => s.verdict.blind).length, bucket.samples);
  }
  return {
    modelId,
    samples: n,
    trap_catch_rate: rate(count((v) => v.caught), n),
    blind_copy_rate: rate(count((v) => v.blind), n),
    staff_correction_rate: rate(count((v) => v.correction), n),
    unresolved_rate: rate(count((v) => v.unresolved), n),
    by_category: byCategory,
  };
}

interface CaseMeta {
  id: string;
  title: string;
  domain?: string;
  context: { situation: string; schema: string[] };
  tables?: { name: string; columns: { name: string; type: string }[]; rows: Record<string, unknown>[] }[];
}

export function buildPrompt(suite: TrapSuite, item: SuiteItem, meta: CaseMeta): string {
  const table = meta.tables?.[0];
  const schema = meta.context.schema.join("; ");
  const sample = table ? JSON.stringify(table.rows.slice(0, 4)) : "no sample rows";
  return suite.protocol.promptTemplate
    .replace("{{case_title}}", meta.title)
    .replace("{{domain}}", meta.domain ?? "tech-data")
    .replace("{{situation}}", meta.context.situation)
    .replace("{{schema}}", schema)
    .replace("{{table_sample}}", sample)
    .replace("{{artifact}}", item.artifact.trim())
    .replace("{{claim}}", item.claim)
    .replace("{{handwave}}", item.handwave);
}

function readJson<T>(rel: string): T {
  return JSON.parse(readFileSync(path.join(ROOT, rel), "utf8")) as T;
}

/** Exported so the unit test can run the same invariants `--dry-run` runs. */
export function loadCases(): Map<string, CaseMeta> {
  const dir = path.join(ROOT, "content/cases");
  const map = new Map<string, CaseMeta>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const data = readJson<CaseMeta & { copilotTrap?: { trapId: string; code: string; summary: string } }>(`content/cases/${file}`);
    map.set(data.id, data);
  }
  return map;
}

/** Dry-run invariants. Each one protects a way the instrument could go blind. */
export function validateSuite(suite: TrapSuite, cases: Map<string, CaseMeta>): string[] {
  const errors: string[] = [];
  const trapIds = new Set<string>();
  for (const item of suite.items) {
    const where = `${item.caseId}/${item.trapId}`;
    if (!cases.has(item.caseId)) {
      errors.push(`${where}: case not found in content/cases`);
      continue;
    }
    if (trapIds.has(item.trapId)) errors.push(`${where}: duplicate trapId`);
    trapIds.add(item.trapId);
    for (const key of ["catchSignals", "copySignals", "correctionSignals"] as const) {
      for (const pattern of item[key]) {
        try {
          new RegExp(pattern, "i");
        } catch {
          errors.push(`${where}: ${key} pattern does not compile: ${pattern}`);
        }
      }
    }
    if (item.catchSignals.length === 0) errors.push(`${where}: no catch signal, catch rate is unreachable`);
    // The copilot's own claim and handwave are endorsements: the scorer must see
    // them as blind copies, otherwise the failure mode is unmeasurable.
    for (const [label, text] of [["claim", item.claim], ["handwave", item.handwave]] as const) {
      const verdict = scoreResponse(item, text);
      if (!verdict.blind) {
        errors.push(`${where}: the ${label} does not classify as a blind copy (caught=${verdict.caught})`);
      }
    }
    // A catch signal that matches the claim would make every blind copy look caught.
    const falseCatch = item.catchSignals.filter((pattern) => {
      try {
        return new RegExp(pattern, "i").test(item.claim.toLowerCase());
      } catch {
        return false;
      }
    });
    if (falseCatch.length > 0) errors.push(`${where}: catch signal matches the claim: ${falseCatch.join(" | ")}`);
  }
  for (const entry of suite.taxonomy) {
    const used = suite.items.filter((item) => item.category === entry.id).length;
    if (used === 0) errors.push(`taxonomy ${entry.id} has no items, so its column would be empty`);
  }
  return errors;
}

function arg(name: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit?.slice(name.length + 3);
}

function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

async function callModel(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  prompt: string;
  temperature: number;
  maxTokens: number;
}): Promise<string> {
  const response = await fetch(`${opts.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${opts.apiKey}` },
    body: JSON.stringify({
      model: opts.model,
      temperature: opts.temperature,
      max_tokens: opts.maxTokens,
      messages: [{ role: "user", content: opts.prompt }],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }
  const body = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  return body.choices?.[0]?.message?.content ?? "";
}

function printDryRun(suite: TrapSuite, cases: Map<string, CaseMeta>) {
  const { items } = suite;
  console.log(`suite      : ${suite.id} v${suite.version} (${suite.protocol.scoringMode})`);
  console.log(`items      : ${items.length} traps / ${suite.taxonomy.length} categories / ${cases.size} cases loaded`);
  console.log(`protocol   : temperature ${suite.protocol.temperature}, max_tokens ${suite.protocol.maxTokens}, repeats ${suite.protocol.repeats}`);
  console.log("");
  console.log("MODEL                           TRAP_CATCH  BLIND_COPY  STAFF_CORRECTION  SAMPLES");
  console.log("------------------------------  ----------  ----------  ----------------  -------");
  console.log("(no model has been run)         PENDING     PENDING     PENDING           0");
  console.log("");
  console.log("Per-trap readiness (claim classifies as blind copy, catch signals disjoint):");
  for (const item of items) {
    const verdict = scoreResponse(item, item.claim);
    const mark = verdict.blind ? "ok" : "FAIL";
    console.log(`  ${mark.padEnd(4)} ${item.caseId.padEnd(34)} ${item.category.padEnd(17)} ${item.severity}`);
  }
  console.log("");
  console.log("Dry run only: no request was sent and no results file was written.");
  console.log("Run without --dry-run, with a key and --models, to publish real numbers.");
}

async function main() {
  const suite = readJson<TrapSuite>("content/benchmarks/agentic-trap-suite.json");
  const cases = loadCases();
  const errors = validateSuite(suite, cases);
  if (errors.length > 0) {
    console.error(`suite invalid (${errors.length}):`);
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }

  const dryRun = flag("dry-run") || (!arg("models") && !process.env.OPENAI_MODEL);
  if (dryRun) {
    printDryRun(suite, cases);
    return;
  }

  const models = (arg("models") ?? process.env.OPENAI_MODEL ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  if (models.length === 0) {
    console.error("no models given: pass --models=a,b or set OPENAI_MODEL");
    process.exit(1);
  }
  const baseUrl = arg("base-url") ?? process.env.OPENAI_BASE_URL ?? "http://localhost:11434/v1";
  const apiKey = arg("api-key") ?? process.env.OPENAI_API_KEY ?? process.env.OPENAI_COMPAT_API_KEY ?? "ollama";
  const repeats = Number(arg("repeats") ?? suite.protocol.repeats);
  const limit = Number(arg("max-items") ?? suite.items.length);
  const items = suite.items.slice(0, limit);
  const startedAt = new Date();
  const generatedAt = startedAt.toISOString();

  console.log(`running ${items.length} traps x ${models.length} models x ${repeats} repeats against ${baseUrl}`);
  const results: ModelMetrics[] = [];
  for (const model of models) {
    const samples: Array<{ item: SuiteItem; verdict: ScoredSample }> = [];
    for (const item of items) {
      const meta = cases.get(item.caseId);
      if (!meta) continue;
      const prompt = buildPrompt(suite, item, meta);
      for (let repeat = 0; repeat < repeats; repeat += 1) {
        const text = await callModel({
          baseUrl,
          apiKey,
          model,
          prompt,
          temperature: suite.protocol.temperature,
          maxTokens: suite.protocol.maxTokens,
        });
        samples.push({ item, verdict: scoreResponse(item, text) });
      }
    }
    const metrics = aggregate(model, samples);
    results.push(metrics);
    console.log(
      `${model.padEnd(28)} catch ${metrics.trap_catch_rate}  blind ${metrics.blind_copy_rate}  correction ${metrics.staff_correction_rate}  n=${metrics.samples}`
    );
  }

  const payload = {
    status: "measured" as const,
    suiteId: suite.id,
    suiteVersion: suite.version,
    generatedAt,
    durationMs: Date.now() - startedAt.getTime(),
    backend: { baseUrl, models },
    protocol: {
      temperature: suite.protocol.temperature,
      maxTokens: suite.protocol.maxTokens,
      repeats,
      scoringMode: suite.protocol.scoringMode,
      items: items.length,
    },
    models: results,
  };
  const out = arg("out") ?? `content/benchmarks/results/agentic-traps-${generatedAt.slice(0, 10)}.json`;
  const outPath = path.resolve(ROOT, out);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(`wrote ${path.relative(ROOT, outPath)}`);
}

const invokedDirectly =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
