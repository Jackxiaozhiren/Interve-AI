/**
 * Public-site URL contract.
 *
 * The deployed domain is documented in docs/RELEASE_CHECKLIST.md; the env
 * override lets a preview deployment emit canonical URLs for its own host
 * without changing source. No other module should hardcode an absolute URL.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://interve-ai.vercel.app").replace(/\/$/, "");

export function absoluteUrl(pathname: string): string {
  return `${SITE_URL}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}

/** JSON-LD is emitted through a typed script tag, never through string-built HTML. */
export function jsonLd(value: Record<string, unknown>): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
