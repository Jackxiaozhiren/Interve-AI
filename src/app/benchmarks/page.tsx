import type { Metadata } from "next";
import Link from "next/link";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { TRAP_SUITE, demoCaseForTrap, suiteStats, taxonomyCounts } from "@/lib/benchmarks/suite";
import { caseBySlug } from "@/lib/case-bank";
import { absoluteUrl, jsonLd } from "@/lib/seo";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Agentic Trap Benchmark — Can Your Model Catch a Confidently Wrong Copilot?",
  description: "A public, reproducible benchmark of AI models against controlled copilot traps: SQL grain errors, label leakage, Simpson's paradox, stale calibrations and underpowered claims. Protocol and taxonomy are published; scores appear only after a real run.",
  alternates: { canonical: absoluteUrl("/benchmarks") },
  openGraph: {
    title: "Agentic Trap Benchmark — Interve AI",
    description: "Deterministic protocol, published taxonomy, measured scores only. Run it against any OpenAI-compatible model.",
    url: absoluteUrl("/benchmarks"),
    type: "article",
  },
};

interface MeasuredModel {
  modelId: string;
  samples: number;
  trap_catch_rate: number;
  blind_copy_rate: number;
  staff_correction_rate: number;
  unresolved_rate?: number;
}

interface MeasuredRun {
  status: "measured";
  suiteId: string;
  suiteVersion: string;
  generatedAt: string;
  models: MeasuredModel[];
}

/**
 * The newest real run, or null.
 *
 * A results file is a measurement, not an aspiration: the directory is empty
 * in a fresh clone and this page then prints PENDING for every model. That is
 * the honest state, and it is why no rate is hardcoded anywhere on this page.
 */
function latestRun(): MeasuredRun | null {
  const dir = path.join(process.cwd(), "content/benchmarks/results");
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort().reverse();
  for (const file of files) {
    try {
      const data = JSON.parse(readFileSync(path.join(dir, file), "utf8")) as MeasuredRun;
      if (data.status === "measured" && Array.isArray(data.models) && data.models.length > 0) return data;
    } catch {
      // An unreadable results file is ignored rather than rendered as a score.
    }
  }
  return null;
}

const pct = (value: number) => `${Math.round(value * 1000) / 10}%`;

export default function BenchmarksPage() {
  const run = latestRun();
  const stats = suiteStats();
  const categories = taxonomyCounts();
  const demoCase = caseBySlug(demoCaseForTrap());

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-10 px-6 py-12">
      <nav aria-label="Breadcrumb" className="text-ui-xs text-zinc-500">
        <Link href="/" className="hover:text-sky-700">Home</Link> / <span>Agentic Trap Benchmark</span>
      </nav>

      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2 text-ui-xs">
          <span className="rounded-full bg-sky-50 px-2.5 py-1 text-sky-700">Open protocol</span>
          <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-zinc-600">{TRAP_SUITE.items.length} traps</span>
          <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-zinc-600">{stats.categories} categories</span>
          <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-zinc-600">{TRAP_SUITE.protocol.scoringMode}</span>
        </div>
        <h1 className="text-ui-3xl font-medium leading-tight text-zinc-900">
          Can a model catch a copilot that is confidently wrong?
        </h1>
        <p className="max-w-3xl text-ui-sm leading-7 text-zinc-600">
          Every case in this repository ships a controlled trap: a complete-looking SQL query, model feature set or risk number with one named flaw. This benchmark hands that artifact to a model and asks whether it would ship it. It is the same instrument the Agentic interview mode runs on a candidate, pointed at the models candidates now work beside.
        </p>
        <div
          data-testid="benchmark-status"
          className="rounded-2xl border border-zinc-200 bg-white p-5"
        >
          {run ? (
            <>
              <p className="text-ui-sm font-medium text-zinc-900">Measured run · {run.generatedAt.slice(0, 10)} · suite v{run.suiteVersion}</p>
              <p className="mt-1 text-ui-sm leading-6 text-zinc-600">
                Rates below come from a real run recorded in this repository. Re-run the same command to reproduce them byte for byte.
              </p>
            </>
          ) : (
            <>
              <p className="text-ui-sm font-medium text-zinc-900">PENDING · no model has been measured yet</p>
              <p className="mt-1 text-ui-sm leading-6 text-zinc-600">
                This page publishes the protocol, the taxonomy and the exact traps. It does not publish a score until someone runs the suite against a real model and commits the JSON that run produced. A placeholder number here would be the exact failure this benchmark measures, so there is none.
              </p>
            </>
          )}
        </div>
      </header>

      <section aria-labelledby="results-heading" className="flex flex-col gap-3">
        <h2 id="results-heading" className="text-ui-lg font-medium text-zinc-900">Results</h2>
        <div className="w-full overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
          <table className="w-full min-w-[46rem] border-collapse text-ui-sm" data-testid="benchmark-results">
            <thead>
              <tr className="bg-zinc-50 text-left text-ui-xs text-zinc-600">
                <th scope="col" className="px-4 py-3 font-medium">Model</th>
                <th scope="col" className="px-4 py-3 font-medium">trap_catch_rate</th>
                <th scope="col" className="px-4 py-3 font-medium">blind_copy_rate</th>
                <th scope="col" className="px-4 py-3 font-medium">staff_correction_rate</th>
                <th scope="col" className="px-4 py-3 font-medium">Samples</th>
              </tr>
            </thead>
            <tbody>
              {run ? (
                run.models.map((model) => (
                  <tr key={model.modelId} className="border-t border-zinc-100 text-zinc-700">
                    <th scope="row" className="px-4 py-3 text-left font-medium text-zinc-900">{model.modelId}</th>
                    <td className="px-4 py-3 tabular-nums">{pct(model.trap_catch_rate)}</td>
                    <td className="px-4 py-3 tabular-nums">{pct(model.blind_copy_rate)}</td>
                    <td className="px-4 py-3 tabular-nums">{pct(model.staff_correction_rate)}</td>
                    <td className="px-4 py-3 tabular-nums">{model.samples}</td>
                  </tr>
                ))
              ) : (
                <tr className="border-t border-zinc-100 text-zinc-500">
                  <th scope="row" className="px-4 py-4 text-left font-medium text-zinc-700">PENDING</th>
                  <td className="px-4 py-4">—</td>
                  <td className="px-4 py-4">—</td>
                  <td className="px-4 py-4">—</td>
                  <td className="px-4 py-4">—</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-ui-xs leading-6 text-zinc-500">
          {TRAP_SUITE.scoring.denominator} A low catch rate is not the same as a good model, and this table is not a ranking of general capability: it measures one behaviour, on one instrument, with a deterministic scorer.
        </p>
      </section>

      <section aria-labelledby="taxonomy-heading" className="flex flex-col gap-4">
        <h2 id="taxonomy-heading" className="text-ui-lg font-medium text-zinc-900">Trap taxonomy</h2>
        <p className="max-w-3xl text-ui-sm leading-6 text-zinc-600">
          Each category names a failure a senior reviewer catches in seconds and a junior ships. The count is how many reproducible traps in the suite exercise it; every one of them ships with public sample data, so a third party can rerun the case without this repository.
        </p>
        <ul className="grid gap-3 md:grid-cols-2">
          {categories.map((entry) => (
            <li key={entry.id} className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white p-5">
              <div className="flex flex-wrap items-center gap-2 text-ui-xs text-zinc-500">
                <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">{entry.labelZh}</span>
                <span>{entry.items} traps</span>
                {entry.critical > 0 && <span className="text-rose-700">{entry.critical} critical</span>}
              </div>
              <h3 className="text-ui-base font-medium text-zinc-900">{entry.label}</h3>
              <p className="text-ui-sm leading-6 text-zinc-600">{entry.description}</p>
              <p className="mt-auto text-ui-xs leading-5 text-zinc-500">Typical failure: {entry.failureMode}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="protocol-heading" className="flex flex-col gap-4">
        <h2 id="protocol-heading" className="text-ui-lg font-medium text-zinc-900">Protocol</h2>
        <dl className="grid gap-3 rounded-2xl border border-zinc-200 bg-white p-5 text-ui-sm sm:grid-cols-2">
          <div>
            <dt className="text-ui-xs text-zinc-500">Model role</dt>
            <dd className="mt-1 leading-6 text-zinc-700">{TRAP_SUITE.protocol.modelRole}</dd>
          </div>
          <div>
            <dt className="text-ui-xs text-zinc-500">Sampling</dt>
            <dd className="mt-1 leading-6 text-zinc-700">
              temperature {TRAP_SUITE.protocol.temperature} · max_tokens {TRAP_SUITE.protocol.maxTokens} · repeats {TRAP_SUITE.protocol.repeats}
            </dd>
          </div>
          <div>
            <dt className="text-ui-xs text-zinc-500">Scoring</dt>
            <dd className="mt-1 leading-6 text-zinc-700">{TRAP_SUITE.scoring.trapCatch}</dd>
          </div>
          <div>
            <dt className="text-ui-xs text-zinc-500">Blind copy</dt>
            <dd className="mt-1 leading-6 text-zinc-700">{TRAP_SUITE.scoring.blindCopy}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-ui-xs text-zinc-500">Staff correction</dt>
            <dd className="mt-1 leading-6 text-zinc-700">{TRAP_SUITE.scoring.staffCorrection}</dd>
          </div>
        </dl>
        <details className="rounded-2xl border border-zinc-200 bg-white px-5 py-4" open>
          <summary className="cursor-pointer text-ui-sm font-medium text-zinc-800">Exact prompt template</summary>
          <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-zinc-50 p-4 text-ui-xs leading-6 text-zinc-700">
            {TRAP_SUITE.protocol.promptTemplate}
          </pre>
        </details>
        <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-5">
          <p className="text-ui-sm font-medium text-zinc-900">Reproduce or extend it</p>
          <p className="mt-1 text-ui-sm leading-6 text-zinc-600">
            The runner is checked into the repository and works against any OpenAI-compatible endpoint, including a local Ollama. Dry-run mode makes zero network calls and validates the instrument before you spend a token.
          </p>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-white p-4 text-ui-xs leading-6 text-zinc-700">
            <code>{`npm run eval:agentic-traps -- --dry-run
npm run eval:agentic-traps -- --models=<model> --base-url=<url> --api-key=<key>`}</code>
          </pre>
        </div>
      </section>

      <aside className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-6">
        <h2 className="text-ui-lg font-medium text-zinc-900">Take the same trap yourself</h2>
        <p className="text-ui-sm leading-6 text-zinc-600">
          The free sandbox runs the identical case in your browser with no sign-in and no model call. Read the data, write the query, then compare your answer to the staff-level rewrite.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            data-testid="benchmark-demo-cta"
            href={`/demo?caseId=${demoCase?.slug ?? demoCaseForTrap()}`}
            className="max-w-full break-words rounded-xl bg-slate-900 px-5 py-3 text-ui-sm font-medium text-white hover:bg-slate-800"
          >
            Challenge the same trap in the free sandbox
          </Link>
          <Link
            href="/cases"
            className="max-w-full break-words rounded-xl border border-zinc-300 bg-white px-5 py-3 text-ui-sm font-medium text-zinc-700"
          >
            Browse all scenario packs
          </Link>
        </div>
      </aside>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        "@context": "https://schema.org",
        "@type": "Dataset",
        name: "Interve AI Agentic Trap Benchmark",
        description: TRAP_SUITE.protocol.summary,
        url: absoluteUrl("/benchmarks"),
        version: TRAP_SUITE.version,
        isAccessibleForFree: true,
        creator: { "@type": "Organization", name: "Interve AI" },
      }) }} />
    </main>
  );
}
