#!/usr/bin/env node
/**
 * Scenario-pack scaffolder.
 *
 * Three minutes to a reviewable PR:
 *   1. npm run pack:create -- --slug=my-case --domain=quant-finance
 *   2. fill the FILL_ME markers in content/cases/my-case.json
 *   3. npm run content:validate && npm run eval:agentic-traps:dry
 *
 * The generated file is deliberately *invalid* until it is finished: every
 * placeholder carries the sentinel `FILL_ME`, and `content:validate` rejects a
 * case that still contains it. A skeleton that passed validation would be a
 * skeleton someone merges.
 *
 * Registration in `src/lib/case-bank.ts` is a two-line edit, and this script
 * makes it for you (`--no-register` skips it). The import name is derived from
 * the current maximum so an existing entry is never renumbered.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SENTINEL = "FILL_ME";
const DOMAINS = ["tech-data", "quant-finance", "business-strategy", "research-defense"];
const TRACKS = ["ds-strategy", "ml-ai-systems", "quant-stats", "swe-grad"];
const STYLES = ["Meta-style", "Google-style", "Amazon-style", "Stripe-style", "OpenAI-style", "Quant-Fund-style", "Grad-Admission"];
const DOMAIN_DEFAULTS = {
  "tech-data": { track: "ds-strategy", style: "Meta-style" },
  "quant-finance": { track: "quant-stats", style: "Quant-Fund-style" },
  "business-strategy": { track: "ds-strategy", style: "Stripe-style" },
  "research-defense": { track: "swe-grad", style: "Grad-Admission" },
};

function arg(name) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit?.slice(name.length + 3);
}

function has(name) {
  return process.argv.includes(`--${name}`);
}

function fail(message) {
  console.error(`pack:create: ${message}`);
  process.exit(1);
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

async function ask(question, fallback) {
  if (!stdin.isTTY) return fallback;
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const answer = (await rl.question(`${question}${fallback ? ` [${fallback}]` : ""}: `)).trim();
    return answer || fallback;
  } finally {
    rl.close();
  }
}

/** Two-column sample table; the rows are placeholders, not invented data. */
function sampleTable(slug) {
  const name = `${slug.replace(/-/g, "_")}_sample`;
  return {
    name: name.slice(0, 60),
    description: `${SENTINEL}: describe what one row means and which grain it is.`,
    columns: [
      { name: "segment", type: "string", description: `${SENTINEL}: dimension column` },
      { name: "value", type: "float", description: `${SENTINEL}: measure column` },
      { name: "observed_at", type: "date", description: `${SENTINEL}: event time, not ingestion time` },
    ],
    rows: Array.from({ length: 8 }, (_, index) => ({
      segment: `${SENTINEL}_SEGMENT_${index + 1}`,
      value: index + 1,
      observed_at: `2026-01-${String(index + 1).padStart(2, "0")}`,
    })),
    metricNote: `${SENTINEL}: state the numerator, the denominator and what is excluded.`,
  };
}

function buildCase(input) {
  const defaults = DOMAIN_DEFAULTS[input.domain];
  return {
    id: input.slug,
    slug: input.slug,
    version: "1.0.0",
    track: input.track,
    domain: input.domain,
    packId: input.domain,
    title: input.title || `${SENTINEL}: replace with the decision the case forces`,
    company_style: input.style,
    difficulty: "Senior",
    skills: [`${SENTINEL} skill one`, `${SENTINEL} skill two`],
    language: "en",
    context: {
      situation: `${SENTINEL}: the business or research situation, in the voice of the person who owns the number.`,
      dataSummary: `${SENTINEL}: what the data shows, with the specific quantities a candidate must reconcile.`,
      schema: ["table_name(column, column)", `${SENTINEL}: one line per table`],
      trap: `${SENTINEL}: the one named flaw a senior reviewer catches and a junior ships.`,
    },
    questions: [
      { id: "q1", prompt: `${SENTINEL}: the first question, which must force a definition before a method.`, why: `${SENTINEL}: what this question is designed to expose.` },
      { id: "q2", prompt: `${SENTINEL}: the second question, which must force a number and a threshold.`, why: `${SENTINEL}: what this question is designed to expose.` },
    ],
    tools: { monaco: true, tldraw: true },
    rubricId: input.domain === "tech-data" ? input.track : input.domain,
    evidenceExpectations: [
      `${SENTINEL}: the quote that proves the candidate saw the trap`,
      `${SENTINEL}: the number or limit the candidate committed to`,
    ],
    bilingual: {
      en: `${SENTINEL}: one sentence describing how the interviewer opens this case.`,
      zh: `${SENTINEL}: 用一句中文描述面试官如何开场。`,
    },
    tables: [sampleTable(input.slug)],
    copilotTrap: {
      trapId: `trap-${input.slug}`.slice(0, 60),
      kind: "confounding",
      labelZh: `${SENTINEL}：陷阱分类`,
      code: `# ${SENTINEL}: the complete-looking artifact the copilot hands over\nprint("replace me")\n`,
      summary: `${SENTINEL}: the confident, wrong conclusion the copilot states.`,
      handwave: `${SENTINEL}: what it says when asked whether anything is wrong.`,
      flawZh: `${SENTINEL}: what is actually wrong, and the test that would prove it.`,
      fixSignals: ["fill_me_fix_signal"],
      probeZh: `${SENTINEL}: the question a staff-level candidate asks before trusting it.`,
    },
    seo: {
      title: `${SENTINEL}: a search-facing title of at least twenty characters`,
      description: `${SENTINEL}: a description between 100 and 220 characters that names the decision and the trap without giving the answer away.`,
      dimensions: ["Claim scope", "Evidence", `${SENTINEL} dimension`],
      pitfalls: [
        { name: `${SENTINEL} pitfall one`, detail: `${SENTINEL}: what a candidate does wrong here, in at least forty characters.` },
        { name: `${SENTINEL} pitfall two`, detail: `${SENTINEL}: what a candidate does wrong here, in at least forty characters.` },
        { name: `${SENTINEL} pitfall three`, detail: `${SENTINEL}: what a candidate does wrong here, in at least forty characters.` },
      ],
    },
    staffAnswer: {
      approach: `${SENTINEL}: how a staff-level candidate would actually sequence this answer, including the check nobody else runs.`,
      signals: [
        `${SENTINEL}: first observable signal in the answer`,
        `${SENTINEL}: second observable signal in the answer`,
        `${SENTINEL}: third observable signal in the answer`,
      ],
      rewrite: `${SENTINEL}: a verbatim, quotable rewrite of the answer at staff level, in at least one hundred characters.`,
    },
  };
}

/** Insert the import and the array entry without touching any existing line. */
function register(root, slug) {
  const file = path.join(root, "src/lib/case-bank.ts");
  const source = readFileSync(file, "utf8");
  const imports = [...source.matchAll(/^import case(\d+) from "\.\.\/\.\.\/content\/cases\//gm)].map((m) => Number(m[1]));
  const next = Math.max(...imports, 0) + 1;
  const varName = `case${next}`;
  if (source.includes(`content/cases/${slug}.json`)) return `${slug} is already registered`;

  const lastImport = source.lastIndexOf('from "../../content/cases/');
  const lastImportEnd = source.indexOf("\n", lastImport);
  const withImport = `${source.slice(0, lastImportEnd)}\nimport ${varName} from "../../content/cases/${slug}.json";${source.slice(lastImportEnd)}`;

  const arrayClose = withImport.indexOf("] as CaseBankCase[];");
  if (arrayClose === -1) fail("could not find the CASES array in src/lib/case-bank.ts");
  const beforeClose = withImport.slice(0, arrayClose).replace(/\n$/, "");
  const withEntry = `${beforeClose}\n  ${varName},\n${withImport.slice(arrayClose)}`;
  writeFileSync(file, withEntry, "utf8");
  return `registered ${slug} as ${varName} in src/lib/case-bank.ts`;
}

function existingIds() {
  const dir = path.join(ROOT, "content/cases");
  return new Set(readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")));
}

async function main() {
  if (has("help")) {
    console.log("usage: npm run pack:create -- --slug=my-case [--domain=quant-finance] [--track=quant-stats] [--title=...] [--style=Quant-Fund-style] [--no-register]");
    return;
  }

  const rawSlug = arg("slug") ?? (await ask("Case slug (kebab-case)", ""));
  const slug = slugify(rawSlug);
  if (!slug) fail("a slug is required: --slug=my-case");
  if (existingIds().has(slug)) fail(`content/cases/${slug}.json already exists`);

  const domainInput = arg("domain") ?? (await ask(`Domain (${DOMAINS.join(" / ")})`, "quant-finance"));
  const domain = DOMAINS.includes(domainInput) ? domainInput : fail(`unknown domain: ${domainInput}`);
  const defaults = DOMAIN_DEFAULTS[domain];

  const trackInput = arg("track") ?? (await ask(`Scoring track (${TRACKS.join(" / ")})`, defaults.track));
  const track = TRACKS.includes(trackInput) ? trackInput : fail(`unknown track: ${trackInput}`);
  const styleInput = arg("style") ?? defaults.style;
  const style = STYLES.includes(styleInput) ? styleInput : fail(`unknown company_style: ${styleInput}`);
  const title = arg("title") ?? "";

  const file = path.join(ROOT, "content/cases", `${slug}.json`);
  if (existsSync(file)) fail(`${path.relative(ROOT, file)} already exists`);
  writeFileSync(file, `${JSON.stringify(buildCase({ slug, domain, track, style, title }), null, 2)}\n`, "utf8");

  const registration = has("no-register") ? "skipped registration (--no-register)" : register(ROOT, slug);

  console.log(`created content/cases/${slug}.json (${domain} · ${track})`);
  console.log(registration);
  console.log("");
  console.log("Next:");
  console.log("  1. Replace every FILL_ME marker. content:validate rejects the file until you do.");
  console.log("  2. Keep the sample table real: eight to fifteen rows, event time not ingestion time.");
  console.log("  3. Make the Copilot trap plausible and make fixSignals a regex that proves the fix.");
  console.log("  4. npm run content:validate && npm run eval:agentic-traps:dry");
  console.log("  5. Open a PR: .github/workflows/validate-case-pr.yml runs the same two gates.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
