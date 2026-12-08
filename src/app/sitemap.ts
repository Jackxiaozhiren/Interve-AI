import type { MetadataRoute } from "next";
import { CASES } from "@/lib/case-bank";
import { absoluteUrl } from "@/lib/seo";

/**
 * Public crawl surface only. Private pilot routes (/setup, /interview,
 * /dashboard, /api/*, /s/*, /share/*) are deliberately absent: a sitemap entry
 * is an advertisement, and a gated page would turn it into a broken promise.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: absoluteUrl("/"), lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/demo"), lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: absoluteUrl("/cases"), lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: absoluteUrl("/benchmarks"), lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    ...CASES.map((item) => ({
      url: absoluteUrl(`/cases/${item.slug}`),
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
