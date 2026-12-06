import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CASES } from "@/lib/case-bank";
import { absoluteUrl, jsonLd } from "@/lib/seo";

type FilterParams = { track?: string; difficulty?: string; company?: string; q?: string };
type SearchParams = Promise<FilterParams>;

const TRACKS = [
  ["ds-strategy", "DS & Product Analytics"],
  ["ml-ai-systems", "ML & AI Systems"],
  ["quant-stats", "Quant & Statistical Modeling"],
  ["swe-grad", "US SWE & Grad Admission"],
] as const;

const DIFFICULTIES = ["Mid", "Senior", "Staff"] as const;
const COMPANIES = [...new Set(CASES.map((c) => c.company_style))].sort();
const CHIP = "inline-flex rounded-full border border-zinc-200 bg-white/70 px-3 py-1.5 text-ui-xs text-zinc-700 hover:border-sky-400 hover:text-sky-700";
const FIELD = "h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-ui-sm text-zinc-900";

export const metadata: Metadata = {
  title: "52 Free Big Tech Interview Cases — DS, ML, Quant & SWE Practice Bank",
  description: "Browse 52 free North American big-tech and quant interview cases with real data traps, table previews and examiner dimensions across DS, ML, Quant, SWE and graduate admissions.",
  alternates: { canonical: absoluteUrl("/cases") },
  openGraph: {
    title: "52 Free Big Tech Interview Cases — Interve AI Case Bank",
    description: "Free, searchable interview cases with sample tables, error traps and staff-level follow-up design.",
    url: absoluteUrl("/cases"),
    type: "website",
  },
};

function withFilter(params: FilterParams, key: keyof FilterParams, value: string): string {
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v && k !== key) next.set(k, v);
  }
  if (value && params[key] !== value) next.set(key, value);
  const query = next.toString();
  return `/cases${query ? `?${query}` : ""}`;
}

export default async function CasesIndexPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const q = (params.q ?? "").trim().toLowerCase();
  const cases = CASES.filter((item) => {
    if (params.track && item.track !== params.track) return false;
    if (params.difficulty && item.difficulty !== params.difficulty) return false;
    if (params.company && item.company_style !== params.company) return false;
    if (!q) return true;
    return [item.title, item.seo.title, item.seo.description, item.company_style, ...item.skills]
      .join(" ").toLowerCase().includes(q);
  });

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-8 px-6 py-12">
      <nav aria-label="Breadcrumb" className="text-ui-xs text-zinc-500">
        <Link href="/" className="hover:text-sky-700">Home</Link> / <span>Case Bank</span>
      </nav>

      <header className="flex flex-col gap-3">
        <p className="text-ui-xs font-medium text-sky-700">Free · No sign-in · {CASES.length} cases</p>
        <h1 className="text-ui-3xl font-medium text-zinc-900">Big tech interview cases with the trap exposed</h1>
        <p className="max-w-3xl text-ui-sm leading-7 text-zinc-600">
          Every case has a real business background, a metric definition, a named failure mode and a staff-level benchmark answer. Read the question and the common traps for free, then practise it live with voice, code and a whiteboard.
        </p>
      </header>

      <form action="/cases" method="get" role="search" aria-label="Filter cases" className="grid gap-3 rounded-2xl border border-zinc-200 bg-white/60 p-4 md:grid-cols-4">
        <label className="flex flex-col gap-1 text-ui-xs text-zinc-600">
          Track
          <select name="track" defaultValue={params.track ?? ""} className={FIELD}>
            <option value="">All tracks</option>
            {TRACKS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-ui-xs text-zinc-600">
          Difficulty
          <select name="difficulty" defaultValue={params.difficulty ?? ""} className={FIELD}>
            <option value="">All levels</option>
            {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-ui-xs text-zinc-600">
          Company style
          <select name="company" defaultValue={params.company ?? ""} className={FIELD}>
            <option value="">All styles</option>
            {COMPANIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-ui-xs text-zinc-600">
          Keyword
          <input name="q" type="search" defaultValue={params.q ?? ""} placeholder="Simpson, leakage, VaR…" className={FIELD} />
        </label>
        <div className="flex flex-wrap gap-2 md:col-span-4">
          <Button type="submit" size="sm" variant="default">Apply filters</Button>
          <Link href="/cases" className={CHIP}>Reset</Link>
        </div>
      </form>

      <div className="flex flex-wrap gap-2" aria-label="Quick filters">
        {TRACKS.map(([id, label]) => (
          <Link key={id} href={withFilter(params, "track", id)} className={CHIP}>{label}</Link>
        ))}
        {DIFFICULTIES.map((d) => (
          <Link key={d} href={withFilter(params, "difficulty", d)} className={CHIP}>{d}</Link>
        ))}
      </div>

      <p data-testid="cases-count" className="text-ui-sm text-zinc-600">{cases.length} of {CASES.length} cases</p>

      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {cases.map((item) => (
          <li key={item.id}>
            <Link href={`/cases/${item.slug}`} data-testid={`case-card-${item.slug}`} className="flex h-full flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 hover:border-sky-400">
              <div className="flex flex-wrap items-center gap-2 text-ui-xs text-zinc-500">
                <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">{item.company_style}</span>
                <span>{item.difficulty}</span>
                <span>{item.track}</span>
              </div>
              <h2 className="text-ui-base font-medium leading-6 text-zinc-900">{item.title}</h2>
              <p className="text-ui-sm leading-6 text-zinc-600">{item.seo.description}</p>
              <div className="mt-auto flex flex-wrap gap-1.5">
                {item.skills.map((s) => <span key={s} className="rounded-full bg-zinc-100 px-2 py-0.5 text-ui-xs text-zinc-600">{s}</span>)}
              </div>
            </Link>
          </li>
        ))}
      </ul>

      {cases.length === 0 && (
        <p className="rounded-xl border border-zinc-200 bg-white p-8 text-ui-sm text-zinc-600">
          No case matches those filters. Reset the filters to see all {CASES.length} cases.
        </p>
      )}

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "Interve AI Interview Case Bank",
        url: absoluteUrl("/cases"),
        numberOfItems: CASES.length,
      }) }} />
    </main>
  );
}
