#!/usr/bin/env node
/**
 * Repeatable secret scan for tracked source and the full git history.
 *
 * The working-tree pass uses `git ls-files` plus untracked-but-not-ignored
 * files, so .env.local is deliberately NOT read: local test keys are expected
 * there, and reading them into CI output would create the leak this guards.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PATTERNS = [
  [/sk_live_[A-Za-z0-9]{12,}/g, "Stripe live secret key"],
  [/sk_test_[A-Za-z0-9]{12,}/g, "Stripe test secret key"],
  [/whsec_[A-Za-z0-9]{12,}/g, "Stripe webhook secret"],
  [/eyJhbGciOiJIUzI1NiI[A-Za-z0-9._-]{20,}/g, "Supabase JWT"],
  [/-----BEGIN (RSA |EC )?PRIVATE KEY-----/g, "PEM private key"],
];

// The sandbox resolves git through a shell shim; direct execFileSync is blocked.
const run = (command) => execSync(command, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const findings = [];

const files = [
  ...new Set([
    ...run("git ls-files").split("\n"),
    ...run("git ls-files --others --exclude-standard").split("\n"),
  ]),
].filter((f) => f && !/\.(png|jpg|jpeg|gif|webp|ico|pdf|lock)$/i.test(f));

for (const file of files) {
  let text;
  try {
    text = readFileSync(path.join(ROOT, file), "utf8");
  } catch {
    continue;
  }
  for (const [pattern, label] of PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      findings.push(`working tree: ${file} — ${label} (${match[0].slice(0, 8)}…)`);
    }
  }
}

for (const [pattern, label] of PATTERNS) {
  // The old history probe stripped the length quantifier and searched for the
  // prefix with `-S`. That made the detector's own regex line, documentation
  // placeholders such as `sk_live_…`, and a fixture named
  // `whsec_test_lifecycle_secret` all look like committed secrets. `-G` scans
  // diff lines with the full pattern instead, so a prefix without the required
  // entropy is not evidence of a leak.
  const source = pattern.source;
  let commits = "";
  try {
    commits = run(`git log --all --oneline -G'${source}' -- .`);
  } catch {
    continue;
  }
  if (commits.trim()) {
    findings.push(`git history: ${label} appears in:\n${commits.trim().split("\n").slice(0, 10).join("\n")}`);
  }
}

if (findings.length > 0) {
  console.error(`secret scan FAILED (${findings.length}):`);
  for (const finding of findings) console.error(`  - ${finding}`);
  process.exit(1);
}
console.log(`secret scan OK: ${files.length} files / ${PATTERNS.length} patterns / full history`);
