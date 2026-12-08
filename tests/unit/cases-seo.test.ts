import { describe, expect, it } from "vitest";
import { CASES } from "@/lib/case-bank";
import { SITE_URL } from "@/lib/seo";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { generateMetadata, generateStaticParams } from "@/app/cases/[slug]/page";
import { metadata as indexMetadata } from "@/app/cases/page";

describe("programmatic case-bank SEO", () => {
  it("statically generates all 61 slugs exactly once", () => {
    const params = generateStaticParams();
    expect(params).toHaveLength(61);
    expect(new Set(params.map((p) => p.slug)).size).toBe(61);
    expect(params.map((p) => p.slug).sort()).toEqual(CASES.map((c) => c.slug).sort());
  });

  it("emits a canonical, keyword-bearing metadata object for every case", async () => {
    for (const item of CASES) {
      const meta = await generateMetadata({ params: Promise.resolve({ slug: item.slug }) });
      expect(meta.title).toContain(item.seo.title);
      expect(meta.description).toBe(item.seo.description);
      expect(meta.alternates?.canonical).toBe(`${SITE_URL}/cases/${item.slug}`);
      expect(meta.openGraph).toMatchObject({ type: "article" });
      expect(meta.keywords).toContain(item.company_style);
    }
    expect(indexMetadata.alternates?.canonical).toBe(`${SITE_URL}/cases`);
  });

  it("publishes the home, demo, index and all case URLs in the sitemap", () => {
    const urls = sitemap().map((entry) => entry.url);
    // home + demo + cases + benchmarks + one URL per case
    expect(urls).toHaveLength(65);
    expect(urls).toContain(`${SITE_URL}/`);
    expect(urls).toContain(`${SITE_URL}/demo`);
    expect(urls).toContain(`${SITE_URL}/cases`);
    expect(urls).toContain(`${SITE_URL}/benchmarks`);
    for (const item of CASES) expect(urls).toContain(`${SITE_URL}/cases/${item.slug}`);
    // A gated page advertised in a sitemap is a broken promise.
    expect(urls.some((u) => /\/dashboard|\/api\/|\/setup|\/interview/.test(u))).toBe(false);
  });

  it("allows only the case bank while keeping private routes disallowed", () => {
    const rules = robots().rules;
    const flat = Array.isArray(rules) ? rules : [rules];
    const allow = flat.flatMap((r) => (Array.isArray(r.allow) ? r.allow : r.allow ? [r.allow] : []));
    const disallow = flat.flatMap((r) => (Array.isArray(r.disallow) ? r.disallow : r.disallow ? [r.disallow] : []));
    expect(allow).toContain("/cases");
    expect(disallow).toContain("/");
    expect(disallow).toContain("/api/");
    expect(disallow).toContain("/dashboard/");
    expect(robots().sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });

  it("keeps the staff answer out of the public SEO preview fields", () => {
    for (const item of CASES) {
      expect(JSON.stringify(item.seo)).not.toContain(item.staffAnswer.rewrite.slice(0, 40));
      expect(item.seo.pitfalls).toHaveLength(3);
    }
  });
});
