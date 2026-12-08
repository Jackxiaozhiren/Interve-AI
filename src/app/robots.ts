// Crawl policy (2026-12-05): the private pilot stays closed, with one explicit
// exception — the public, keyless case bank, its SEO pages and the published
// Agentic trap benchmark. /benchmarks is a protocol and a results table, never
// a session surface, so it is safe to index for the same reason /cases is.
//
// The previous version used a single `Disallow: /` because the site had no
// anonymous content worth indexing. That is no longer true: /cases and
// /cases/[slug] are static, contain no session data and exist precisely to be
// discovered through search. Keeping `Disallow: /` as the broad rule while
// adding a more specific `Allow` is the standard robot exclusion precedence:
// the longest matching path wins, so only the case bank is advertised.
//
// `/api/` and `/dashboard/` are named explicitly as a second line of defence
// even though the broad rule already covers them — they are the two private
// surfaces a future "make more pages public" edit is most likely to miss.
// Proxy.ts carries the matching X-Robots-Tag exemption for the same paths:
// robots.txt stops new crawls, the header removes existing index entries.
import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: "*",
      allow: ["/cases", "/cases/", "/benchmarks", "/sitemap.xml"],
      disallow: ["/", "/api/", "/dashboard/"],
    }],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
