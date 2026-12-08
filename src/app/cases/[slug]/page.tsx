import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CASES, caseBySlug, domainOf } from "@/lib/case-bank";
import { packForDomain } from "@/lib/scenario-packs";
import { absoluteUrl, jsonLd } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return CASES.map((item) => ({ slug: item.slug }));
}

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const item = caseBySlug(slug);
  if (!item) return {};
  const url = absoluteUrl(`/cases/${item.slug}`);
  return {
    title: `${item.seo.title} | Interve AI`,
    description: item.seo.description,
    keywords: [item.title, item.company_style, item.difficulty, ...item.skills],
    alternates: { canonical: url },
    openGraph: {
      title: item.seo.title,
      description: item.seo.description,
      url,
      type: "article",
      siteName: "Interve AI",
    },
    twitter: { card: "summary_large_image", title: item.seo.title, description: item.seo.description },
  };
}

export default async function CaseDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const item = caseBySlug(slug);
  if (!item) notFound();
  const url = absoluteUrl(`/cases/${item.slug}`);
  const preview = item.tables?.[0];
  const domain = domainOf(item);
  const pack = packForDomain(domain);

  return (
    <main className="mx-auto flex min-h-screen w-full min-w-0 max-w-4xl flex-col gap-8 px-6 py-12">
      <nav aria-label="Breadcrumb" className="flex flex-wrap break-words text-ui-xs text-zinc-500">
        <Link href="/">Home</Link> / <Link href="/cases">Case Bank</Link> / <span>{item.title}</span>
      </nav>

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 text-ui-xs text-zinc-600">
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">{item.company_style}</span>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5">{item.difficulty}</span>
          <Link href={`/cases?domain=${domain}`} className="rounded-full bg-zinc-100 px-2 py-0.5 hover:text-sky-700">{pack.name}</Link>
          <span>{item.track}</span>
          <span>{item.questions.length} follow-ups</span>
        </div>
        <h1 className="text-ui-3xl font-medium leading-tight text-zinc-900">{item.title}</h1>
        <p className="text-ui-sm leading-7 text-zinc-600">{item.seo.description}</p>
        <p className="text-ui-xs leading-6 text-zinc-500">
          Scored against the {pack.rubricIds.includes(domain) ? `${pack.name} rubric` : `${item.track} rubric`} · {pack.tagline}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {item.skills.map((skill) => <span key={skill} className="rounded-full bg-zinc-100 px-2 py-0.5 text-ui-xs text-zinc-600">{skill}</span>)}
        </div>
      </header>

      <section className="w-full min-w-0 rounded-2xl border border-zinc-200 bg-white p-6" aria-labelledby="case-background">
        <h2 id="case-background" className="text-ui-lg font-medium text-zinc-900">Question background</h2>
        <p className="mt-3 text-ui-sm leading-7 text-zinc-700">{item.context.situation}</p>
        <p className="mt-3 text-ui-sm leading-7 text-zinc-700">{item.context.dataSummary}</p>
      </section>

      <section className="w-full min-w-0 rounded-2xl border border-zinc-200 bg-white p-6" aria-labelledby="case-dimensions">
        <h2 id="case-dimensions" className="text-ui-lg font-medium text-zinc-900">What the interviewer grades</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {item.seo.dimensions.map((dimension) => (
            <li key={dimension} className="rounded-xl bg-zinc-50 px-3 py-2 text-ui-sm text-zinc-700">{dimension}</li>
          ))}
        </ul>
      </section>

      {preview && (
        <section className="w-full min-w-0 rounded-2xl border border-zinc-200 bg-white p-6" aria-labelledby="case-schema">
          <h2 id="case-schema" className="text-ui-lg font-medium text-zinc-900">Sample data preview</h2>
          <p className="mt-2 text-ui-sm text-zinc-600">Table <code className="rounded bg-zinc-100 px-1">{preview.name}</code> — {preview.description}</p>
          <div className="mt-3 w-full max-w-full overflow-x-auto">
            <table className="w-full min-w-[36rem] border-collapse text-ui-xs">
              <thead>
                <tr className="bg-zinc-50 text-left text-zinc-700">
                  {preview.columns.map((column) => <th key={column.name} scope="col" className="border-b border-zinc-200 px-3 py-2 font-medium">{column.name} · {column.type}</th>)}
                </tr>
              </thead>
              <tbody>
                {preview.rows.slice(0, 3).map((row, i) => (
                  <tr key={i} className="text-zinc-600">
                    {preview.columns.map((column) => <td key={column.name} className="border-b border-zinc-100 px-3 py-2">{String(row[column.name] ?? "—")}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.metricNote && <p className="mt-3 text-ui-xs leading-6 text-zinc-500">{preview.metricNote}</p>}
        </section>
      )}

      {!preview && (
        <section className="w-full min-w-0 rounded-2xl border border-zinc-200 bg-white p-6">
          <h2 className="text-ui-lg font-medium text-zinc-900">Data context</h2>
          <ul className="mt-3 list-disc pl-5 text-ui-sm leading-7 text-zinc-700">
            {item.context.schema.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </section>
      )}

      <section className="w-full min-w-0 rounded-2xl border border-zinc-200 bg-white p-6" aria-labelledby="case-pitfalls">
        <h2 id="case-pitfalls" className="text-ui-lg font-medium text-zinc-900">Three traps candidates miss</h2>
        <div className="mt-3 flex flex-col gap-3">
          {item.seo.pitfalls.map((pitfall, index) => (
            <details key={pitfall.name} className="rounded-xl border border-zinc-200 px-4 py-3" open={index === 0}>
              <summary className="cursor-pointer text-ui-sm font-medium text-zinc-800">{index + 1}. {pitfall.name}</summary>
              <p className="mt-2 text-ui-sm leading-6 text-zinc-600">{pitfall.detail}</p>
            </details>
          ))}
        </div>
      </section>

      <aside className="flex w-full min-w-0 flex-col gap-3 rounded-2xl border border-sky-200 bg-sky-50/60 p-6">
        <h2 className="text-ui-lg font-medium text-zinc-900">Practice this case live</h2>
        <p className="text-ui-sm leading-6 text-zinc-600">
          Voice follow-ups, Monaco code and a tldraw whiteboard, graded against the same Rubric V2 evidence contract. No sign-in needed for the zero-LLM sandbox.
        </p>
        <div className="flex flex-wrap gap-3" data-testid="case-cta-group">
          <Link data-testid="case-practice-cta" href={`/interview?caseId=${item.slug}`} className="max-w-full break-words rounded-xl bg-slate-900 px-5 py-3 text-ui-sm font-medium text-white hover:bg-slate-800">
            Practice This Case Live (Voice + Code + Whiteboard)
          </Link>
          <Link data-testid="case-demo-cta" href={`/demo?caseId=${item.slug}`} className="max-w-full break-words rounded-xl border border-sky-300 bg-white px-5 py-3 text-ui-sm font-medium text-sky-800 hover:border-sky-500">
            Try the free sandbox
          </Link>
          <Link data-testid="case-rewrite-cta" href={`/login?from=${encodeURIComponent(`/cases/${item.slug}`)}`} className="max-w-full break-words rounded-xl border border-zinc-300 bg-white px-5 py-3 text-ui-sm font-medium text-zinc-700">
            查看 Staff 级逐字重写示例（登录后解锁）
          </Link>
        </div>
      </aside>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        "@context": "https://schema.org",
        "@type": "LearningResource",
        name: item.title,
        description: item.seo.description,
        url,
        learningResourceType: "Interview case study",
        educationalLevel: item.difficulty,
        keywords: item.skills.join(", "),
        isAccessibleForFree: true,
        inLanguage: "en",
      }) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
          { "@type": "ListItem", position: 2, name: "Case Bank", item: absoluteUrl("/cases") },
          { "@type": "ListItem", position: 3, name: item.title, item: url },
        ],
      }) }} />
    </main>
  );
}
