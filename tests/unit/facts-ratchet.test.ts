// V11 R-16 / Ring B: the debt ratchet is enforced by CI, not by a human
// re-running greps each audit round. Ten master prompts documented baselines in
// prose and every one of them went stale within a day; this test makes a stale
// baseline structurally impossible by re-deriving it on every `npm run verify`.
//
// Two failure modes matter and are both covered:
//   1. debt grew            -> a ceiling key exceeds its limit
//   2. a guard went blind   -> a ratchet key stopped being measured (renamed or
//      deleted probe), which would otherwise leave the ledger quietly guarding
//      nothing at all.
import { execFileSync } from "node:child_process";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  collectFacts,
  countHardInternalNavigations,
  countMouseOnlyInteractions,
  findDeadControls,
  findUnreferencedProductionDeps,
  importedSpecifiers,
  evaluateRatchet,
  numericLeaves,
  RATCHET_KEYS,
  seedBlockers,
  untestedChatCallbacks,
} from "../../scripts/audit-facts.mjs";
import { readRepo, walkRepo } from "./repo-tree";

const LIMITS_FILE = path.join(process.cwd(), "docs/audit/facts.limits.json");
const facts = collectFacts();
const limits = fs.existsSync(LIMITS_FILE) ? JSON.parse(fs.readFileSync(LIMITS_FILE, "utf8")) : null;

describe("audit-facts baseline derivation (V11 Phase 0)", () => {
  it("reads installed versions from node_modules, not from declared ranges", () => {
    expect(facts.runtime.installed.next).toMatch(/^\d+\.\d+\.\d+/);
    expect(facts.runtime.installed.ai).toMatch(/^\d+\.\d+\.\d+/);
    expect(facts.runtime.installed.react).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("resolves tree position from git rather than memory", () => {
    expect(facts.git.head).toMatch(/^[0-9a-f]{7,}$/);
    expect(Array.isArray(facts.git.dirty)).toBe(true);
    expect(facts.meta.dirtyEntries).toBe(facts.git.dirty.length);
  });

  // Which entries may legitimately have no commit to attribute? Asked of git itself,
  // with a different command than the collector uses (`ls-tree -r HEAD` rather than
  // `log -1 -- <path>`), so the check is an outside oracle and not a restatement.
  // One `ls-tree` for the whole test replaces a `cat-file` spawn per dirty entry:
  // under a full parallel run the old shape ran out of its 5s test budget even
  // though every answer was correct, which made `npm run verify` flaky.
  const headPaths = new Set(
    execFileSync("git", ["ls-tree", "-r", "-z", "--name-only", "HEAD"], { encoding: "utf8" })
      .split("\0")
      .filter(Boolean),
  );
  const existsInHead = (p: string) => headPaths.has(p);

  it("attributes every dirty entry to a last touch, or null when it has no history", () => {
    // The old rule was `status.includes("?")`, which made `git add` of a new file —
    // the ordinary state of a half-finished commit — fail `npm run verify` with
    // "toMatch() expects to receive a string, but got object", because a staged-new
    // entry (`A`) has no commit yet either. Measured in a worktree, and again with a
    // conflicted merge in progress, where every `A` row hit it.
    for (const entry of facts.git.dirty) {
      const historyless =
        entry.status.includes("?") ||
        (!existsInHead(entry.path) && !(entry.renamedFrom && existsInHead(entry.renamedFrom)));
      if (historyless) {
        expect(entry.lastTouch, `${entry.path} (${entry.status}) has no commit to attribute`).toBeNull();
      } else {
        // Checked as a type first: `toMatch()` on `null` raises its own TypeError and
        // buries the path and status this message exists to name, which is how this
        // assertion read for a whole session before anyone looked.
        if (typeof entry.lastTouch !== "string") {
          throw new Error(
            `${entry.path} (${entry.status}) has a commit in HEAD, but the collector attributed ${String(entry.lastTouch)}`,
          );
        }
        expect(entry.lastTouch).toMatch(/^[0-9a-f]{7}$/);
        expect(entry.ageDays).toBeTypeOf("number");
      }
    }
  });
});

describe("ratchet ledger integrity", () => {
  it("exists and declares a limit for every ratchet-eligible key", () => {
    expect(limits, "run `npm run facts:seed` to create docs/audit/facts.limits.json").toBeTruthy();
    for (const key of Object.keys(RATCHET_KEYS)) {
      expect(limits.ceiling, `missing ceiling for ${key}`).toHaveProperty(key);
    }
  });

  it("never ratchets a key the collector stopped measuring", () => {
    const leaves = numericLeaves(facts);
    for (const key of Object.keys(RATCHET_KEYS)) {
      expect(typeof leaves[key], `${key} is declared but not measured`).toBe("number");
    }
  });

  it("explains every limit it carries, and stops explaining the ones it dropped", () => {
    // `_keys` is the half an owner actually reads before approving a DDL or dropping
    // a dependency: what the ceiling guards and what would reopen it. It is written
    // from RATCHET_KEYS by `--seed`, so a key added by hand simply has no note, and
    // nothing said so. Measured on 2026-10-13 while adding one: 16 keys carried a
    // limit and 14 carried a note — the new one, plus `hardInternalNavigations`,
    // which has been guarding a ceiling since 2026-10-05 without a word in the
    // ledger. Both directions are checked, because a note left behind by a deleted
    // key reads to the next reader as a rule that is still in force.
    const limited = [...Object.keys(limits.ceiling), ...Object.keys(limits.floor)].sort();
    const noted = Object.keys(limits._keys ?? {}).sort();
    const unexplained = limited.filter((k) => !noted.includes(k));
    expect(unexplained, `limits with no note in ${LIMITS_FILE}: ${unexplained.join(", ")}`).toEqual([]);
    const orphanNotes = noted.filter((k) => !limited.includes(k));
    expect(orphanNotes, `notes for keys the ledger no longer ratchets: ${orphanNotes.join(", ")}`).toEqual([]);

    // A note that only restates the key explains nothing, which is the failure mode
    // a completeness check alone cannot see. Flip condition: shorten any note to its
    // own name and this reddens.
    const stubs = Object.entries(limits._keys ?? {}).filter(
      ([key, note]) =>
        typeof note !== "string" ||
        !/\s/.test(note.trim()) ||
        note.trim() === key ||
        note.trim() === key.split(".").pop(),
    );
    expect(stubs, `notes that restate their key instead of explaining it: ${stubs.map(([k]) => k).join(", ")}`).toEqual([]);
  });

  it("carries the collector's own words for each note, not a copy of them", () => {
    // `_keys` is written from `RATCHET_KEYS` by `--seed`, so every note in the ledger is
    // a *copy* — and copies drift. Measured on 2026-10-22 while lowering one ceiling: 5 of
    // 16 notes disagreed with the code that owns the rule, in both directions. The ledger
    // had the current repo-walker queue while the code still described the migration count
    // from when it was written; the dead-control and `as never` notes were richer in code
    // than in the file an owner reads before approving a DDL. A note that reads like a
    // source of truth and is not one is worse than no note. Flip condition: edit either
    // side alone and this reddens.
    const codeNotes: Record<string, string> = RATCHET_KEYS;
    const ledgerNotes: Record<string, string> = limits?._keys ?? {};
    const drift = [...new Set([...Object.keys(ledgerNotes), ...Object.keys(codeNotes)])].filter(
      (key) => ledgerNotes[key] !== codeNotes[key],
    );
    expect(drift, `ledger notes that are not the collector's text: ${drift.join(", ")}`).toEqual([]);
  });
});

describe("debt ratchet (Ring B)", () => {
  it("no ceiling is exceeded — debt may only shrink", () => {
    const { violations } = evaluateRatchet(facts, limits);
    expect(
      violations,
      `ratchet violations:\n${violations.map((v) => `  ${v.kind} ${v.key}: actual=${v.actual} limit=${v.limit} (${v.problem})`).join("\n")}`,
    ).toEqual([]);
  });
});

describe("capability contradiction probes", () => {
  it("flags a callback used in src that no test names", () => {
    // The probe that earned its keep: a v6->v7 chat callback change survived a
    // green `verify` because nothing tested it.
    //
    // It is driven through a forged corpus instead of iterating over the live
    // answer, because the live answer is `[]` and a loop over an empty array
    // certifies nothing: that is how this arm shipped vacuous while a header
    // comment — `// v7 calls onFinish(event) …` — was credited as the test that
    // names the callback. Both halves now read the parse tree, so prose is not
    // evidence either way, and this fixture is what proves the probe still can
    // tell the two apart.
    const bodies = new Map([
      ["src/room.tsx", "const c = useChat({ onFinish: (event) => speak(event) });"],
      ["src/chat-route.ts", "return toUIMessageStreamResponse({ onError: notify });"],
      ["tests/unit/wired.test.ts", "expect(config.onError).toBeTypeOf('function');"],
      ["tests/unit/prose.test.ts", "// v6 called onFinish(message); v7 calls onFinish(event)\nexport const note = 1;\n"],
      ["tests/unit/measurer.test.ts", "expect(measured).toEqual(['onFinish']);\n"],
    ]);
    expect(
      untestedChatCallbacks({
        srcFiles: ["src/room.tsx", "src/chat-route.ts"],
        testFiles: ["tests/unit/wired.test.ts", "tests/unit/prose.test.ts", "tests/unit/measurer.test.ts"],
        read: (f: string) => bodies.get(f) ?? "",
      }),
      "onFinish is wired in src, named only in a comment and in a measurer's expected value: neither credits coverage"
    ).toEqual(["onFinish"]);
  });

  it("reports nothing once the wired callback is named in code", () => {
    // The compliant half of the same predicate. Without it the arm above could
    // be satisfied by a detector that reports every wired callback forever.
    const bodies = new Map([
      ["src/room.tsx", "const c = useChat({ onFinish: (event) => speak(event) });"],
      ["tests/unit/wired.test.ts", "expect(config.onFinish).toBeTypeOf('function');"],
    ]);
    expect(
      untestedChatCallbacks({
        srcFiles: ["src/room.tsx"],
        testFiles: ["tests/unit/wired.test.ts"],
        read: (f: string) => bodies.get(f) ?? "",
      })
    ).toEqual([]);
  });

  it("measures the live tree with the predicate the fixture ran through", () => {
    // Wiring proof: `collectCapabilities` must call this exported predicate, not
    // keep its own copy of a text scan. Reverting the collector to a regex over
    // raw file text makes the two sides disagree and reddens this.
    const src = walkRepo("src", (rel) => /\.(ts|tsx)$/.test(rel));
    const tests = walkRepo("tests", (rel) => /\.(ts|tsx)$/.test(rel));
    expect(facts.capabilities.untestedChatCallbacks).toEqual(
      untestedChatCallbacks({ srcFiles: src, testFiles: tests, read: readRepo })
    );
  });

  it("keeps warnings coupled to the facts that produced them", () => {
    const { warnings, pwa, bundler } = facts.capabilities;
    if (warnings.includes("manifest_declares_standalone_display_without_service_worker")) {
      expect(pwa.serviceWorkerFiles).toBe(0);
      expect(pwa.manifestDisplay).toBeTruthy();
    }
    if (warnings.includes("webpack_config_block_present_but_build_scripts_do_not_select_webpack")) {
      expect(bundler.webpackConfigBlock).toBe(true);
      expect(bundler.webpackFlagInScripts).toBe(false);
    }
  });
});

describe("path-pinned probes read what their names claim (V11 R-19)", () => {
  it("no probe reported a number from a file it never opened", () => {
    expect(facts.capabilities.probeBlindPaths).toEqual([]);
  });

  it("measures cancellation in the layer routes actually call", () => {
    // The bug this pins: `abortControllerInApiClient` read src/lib/api-client.ts,
    // which is a typed Supabase row shim and issues no HTTP. It reported "no
    // cancellation in the API client" — true, and about the wrong module, while
    // the shared guard every route funnels through had the AbortController all
    // along. Both halves are re-derived from disk so a probe cannot drift from
    // its own name without this failing.
    const guardFile = path.join(process.cwd(), "src/lib/api/guard.ts");
    expect(fs.existsSync(guardFile), "the request guard moved; repoint the probe").toBe(true);
    const constructed = (fs.readFileSync(guardFile, "utf8").match(/new AbortController/g) ?? []).length;
    expect(constructed).toBe(facts.capabilities.networkLayer.abortControllersInRequestGuard);
    expect(constructed).toBeGreaterThan(0);

    const apiDir = path.join(process.cwd(), "src/app/api");
    const adopters = fs
      .readdirSync(apiDir, { recursive: true })
      .filter((f): f is string => typeof f === "string" && f.endsWith(".ts"))
      .filter((f) => /from ["']@\/lib\/api\/guard["']/.test(fs.readFileSync(path.join(apiDir, f), "utf8")));
    expect(adopters.length).toBe(facts.capabilities.networkLayer.routesUsingRequestGuard);
    expect(adopters.length).toBeGreaterThan(0);
  });
  it("reports the longest source file as a line count, not a list length", () => {
    // Why this matters for the split in flight: numericLeaves maps an ARRAY to
    // its length, so `debt.longestSourceFiles` hands the ratchet the number 5 —
    // how many rows the probe prints, not how long anything is. A ceiling on it
    // would guard the size of the report while the files grew without bound.
    const srcDir = path.join(process.cwd(), "src");
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        return e.isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
      });
    const measured = walk(srcDir)
      .map((p) => fs.readFileSync(p, "utf8").split("\n").length)
      .sort((a, b) => b - a)[0];

    expect(facts.debt.longestSourceFileLines, "the probe must expose a scalar a ceiling can bind to").toBe(measured);
    // Same file both ways, or the two halves agree by accident.
    expect(facts.debt.longestSourceFiles[0].lines).toBe(measured);
    expect(measured).toBeGreaterThan(1000);
  });
});

describe("seed provenance (V11 R-18)", () => {
  it("accepts a clean tree", () => {
    expect(seedBlockers({ git: { dirty: [] } })).toEqual([]);
  });

  it("blocks on uncommitted edits", () => {
    expect(seedBlockers({ git: { dirty: [{ path: "src/a.ts", status: "M" }] } })).toEqual(["src/a.ts"]);
  });

  it("blocks on untracked files, which a CI checkout never contains", () => {
    const blockers = seedBlockers({ git: { dirty: [{ path: "docs/audit/NEW.md", status: "??" }] } });
    expect(blockers).toEqual(["docs/audit/NEW.md"]);
  });

  it("survives the shapes collectFacts actually emits", () => {
    expect(seedBlockers(undefined)).toEqual([]);
    expect(seedBlockers({})).toEqual([]);
    expect(seedBlockers({ git: {} })).toEqual([]);
    expect(seedBlockers(facts)).toEqual(facts.git.dirty.map((entry) => entry.path));
  });
});

/**
 * The hard-navigation metric decides on the parse tree, so prose about a
 * navigation is not a navigation. The regex version it replaced counted the
 * adjudication comment itself, which is how a ratchet ends up teaching people
 * to reword documentation instead of code.
 */
describe("countHardInternalNavigations", () => {
  const cases: [string, string, number][] = [
    ["assignment through window", 'window.location.href = "/dashboard";', 1],
    ["bare location.assign", 'location.assign("/dashboard");', 1],
    ["document.location.replace", 'document.location.replace("/x");', 1],
    ["handler inside JSX", 'const B = () => (<button onClick={() => (window.location.href = "/setup")} />);', 1],
    ["named in a line comment", '// window.location.href = "/dashboard"\nconst a = 1;', 0],
    ["named in a block comment", '/* location.assign("/x") */\nconst a = 1;', 0],
    ["reading href is not a navigation", "const here = window.location.href;", 0],
    ["another object's location field", 'state.location.assign("/x"); "abc".replace("a", "b");', 0],
  ];
  it.each(cases)("counts %s", (_label, body, expected) => {
    expect(countHardInternalNavigations(body, "probe.tsx")).toBe(expected);
  });

  it("finds the one adjudicated case, and only there", () => {
    // The ceiling says 1. This says which file owns it, so deleting the
    // settlement reload cannot be paid for by adding one somewhere else.
    expect(facts.debt.hardInternalNavigations).toBe(1);
    for (const [file, expected] of [
      ["src/components/interview/useInterviewSettlement.ts", 1],
      ["src/app/error.tsx", 0],
      ["src/components/dashboard/SessionDetailModal.tsx", 0],
    ] as [string, number][]) {
      const body = fs.readFileSync(path.join(process.cwd(), file), "utf8");
      expect(countHardInternalNavigations(body, file), file).toBe(expected);
    }
  });
});

describe("production dependencies the code does not back", () => {
  it("counts a CSS @import and a lazy import() as real use", () => {
    // Both were false positives while the scan looked only at static `from "x"`.
    const deps = ["tw-animate-css", "canvas-confetti", "mermaid"];
    // `findUnreferencedProductionDeps` receives specifiers already extracted from the
    // source text, so they are bare here: passing the quotes was my fixture's bug, and
    // it read as a live false positive on the first run.
    const specs = ["tw-animate-css", "canvas-confetti", "next/navigation"];
    expect(findUnreferencedProductionDeps(deps, specs, () => [])).toEqual(["mermaid"]);
  });

  it("extracts specifiers from code, and a sentence naming a package is not code", () => {
    // The ledger above is only worth trusting if the specifiers behind it came from
    // imports. The extractor matched a regex over raw file text, so prose like
    // `// restyled from "mermaid"` counted as use — the same failure mode this repo
    // has now fixed three times over: the anon-bridge detector keyed on policy
    // *names*, the `any` counter read comments as type annotations, and the
    // orphan-route probe read a sentence about an endpoint as traffic.
    expect(importedSpecifiers('// restyled from "mermaid" when the chart lands\nconst x = 1;', "a.ts")).toEqual([]);
    expect(importedSpecifiers('import { X } from "next/navigation";', "a.ts")).toEqual(["next/navigation"]);
    expect(importedSpecifiers('const m = await import("canvas-confetti");', "a.ts")).toEqual(["canvas-confetti"]);
    expect(importedSpecifiers('export * from "geist/core";', "a.ts")).toEqual(["geist/core"]);
    // CSS has no TypeScript parser, so its `@import` stays a text rule — and stays
    // honest because the file kind is what decides which instrument runs.
    expect(importedSpecifiers('@import "tw-animate-css";', "globals.css")).toEqual(["tw-animate-css"]);
  });

  it("closes over the peer requirements of what is used, so the framework runtime is not called dead", () => {
    // `react-dom` appears in no source file: `next` requires it as a peer. A ratchet
    // that flags the runtime teaches people to distrust the ratchet.
    const peersOf = (name: string) => (name === "next" ? ["react", "react-dom"] : []);
    expect(findUnreferencedProductionDeps(["react-dom", "mermaid"], ["next/navigation"], peersOf)).toEqual([
      "mermaid",
    ]);
  });

  it("names exactly the four this ledger was opened for, and no more", () => {
    expect(facts.debt.unreferencedProductionDeps.sort()).toEqual([
      "dexie",
      "dexie-react-hooks",
      "geist",
      "mermaid",
    ]);
  });

  it("keeps the adjudication text about the packages the metric actually found", () => {
    // A note that describes last cycle's list is how a ceiling becomes a formality.
    const note = limits._keys["debt.unreferencedProductionDeps"];
    for (const name of facts.debt.unreferencedProductionDeps) {
      expect(note, `the ledger note never names ${name}`).toContain(`\`${name}\``);
    }
  });
});

describe("countMouseOnlyInteractions", () => {
  const count = (body: string) =>
    countMouseOnlyInteractions(`export const C = () => (\n${body}\n);\n`, "probe.tsx");

  it.each([
    ["a bare click on a div", `<div onClick={go} />`, 1],
    ["a click on a div that also answers keys", `<div onClick={go} onKeyDown={keys} />`, 0],
    ["a native button", `<button onClick={go} />`, 0],
    ["a native anchor", `<a onClick={go} />`, 0],
    ["a custom component (it may forward to a real control)", `<Toggle onClick={go} />`, 0],
    ["a press-and-drag handler on a span", `<span onMouseDown={go} />`, 1],
    ["a div given a role but no key handler", `<div role="button" tabIndex={0} onClick={go} />`, 1],
  ])("counts %s", (_label, body, want) => {
    expect(count(body)).toBe(want);
  });

  it("sees a motion.div, which is the point", () => {
    // eslint-plugin-jsx-a11y resolves only simple identifiers, so in a codebase that
    // renders `motion.div` everywhere its two a11y rules under-count the class badly:
    // measured on 2026-10-06, the eslint pair reported 11 errors over 8 elements while
    // this walk finds 9 *narrower* cases, 6 of them `motion.div`.
    expect(count(`<motion.div onClick={go} />`)).toBe(1);
    expect(count(`<motion.div role="dialog" onClick={backdrop} onKeyDown={keys} />`)).toBe(0);
  });

  it("stays blind to prose, so the note about the rule cannot raise the number", () => {
    const prose = `// A <div onClick={x} /> here would be counted; this comment is not one.\n`;
    expect(countMouseOnlyInteractions(prose, "notes.ts")).toBe(0);
    expect(count(`${prose}<div onClick={go} />`)).toBe(1);
  });

  it("is not vacuous: it counts the repo, and the repo is at its ceiling today", () => {
    // `<=`, not `===`: a fix must lower the count without breaking this test, and the
    // ledger is lowered deliberately afterwards. An equality here would punish the very
    // change the ratchet exists to invite.
    expect(facts.debt.mouseOnlyInteractions).toBeGreaterThan(0);
    expect(facts.debt.mouseOnlyInteractions).toBeLessThanOrEqual(
      limits.ceiling["debt.mouseOnlyInteractions"],
    );
  });
});

describe("findDeadControls", () => {
  const find = (body: string) =>
    findDeadControls(`export const C = () => (\n${body}\n);\n`, "probe.tsx").length;

  it.each([
    ["a Button with nothing behind it", `<Button>Save Profile</Button>`, 1],
    ["the same button once it has a handler", `<Button onClick={save}>Save Profile</Button>`, 0],
    ["a button wrapped in a Link", `<Link href="/setup"><Button>Start</Button></Link>`, 0],
    ["a submit button inside a form", `<form onSubmit={go}><Button type="submit">Send</Button></form>`, 0],
    ["a button handed to a primitive through render=", `<Close render={<Button>Close</Button>} />`, 0],
    ["a button that spreads props it may receive a handler through", `<Button {...props}>Go</Button>`, 0],
    ["a disabled button", `<Button disabled>Soon</Button>`, 0],
    ["type=button is not an escape", `<button type="button">Noop</button>`, 1],
    ["a checkbox with no onChange", `<input type="checkbox" defaultChecked />`, 1],
    ["a wired checkbox", `<input type="checkbox" checked={on} onChange={toggle} />`, 0],
    ["a select with no onChange", `<select><option value="a">a</option></select>`, 1],
  ])("counts %s", (_label, body, want) => {
    expect(find(body)).toBe(want);
  });

  it("is not vacuous: the walk that reads the clean repo finds a control planted in it", () => {
    const file = "src/app/dashboard/settings/page.tsx";
    const page = fs.readFileSync(path.join(process.cwd(), file), "utf8");
    expect(findDeadControls(page, file), "the shipped settings page must be clean").toHaveLength(0);

    // Un-wire the sign-out button in memory. The plant has to be proven to have
    // removed something, or a green result here would only mean the fixture and
    // the source had drifted apart.
    const anchor = "                onClick={() => void logout()}\n";
    expect(page.split(anchor).length - 1, "the wired sign-out handler moved").toBe(1);
    const planted = page.replace(anchor, "");
    expect(planted.length, "the plant did not land").toBeLessThan(page.length);
    expect(findDeadControls(planted, file)).toHaveLength(1);
  });

  it("holds the repo at its ceiling of zero, by name", () => {
    expect(limits.ceiling["debt.deadControls"]).toBe(0);
    expect(facts.debt.deadControls).toBe(0);
    expect(facts.debt.deadControlFiles).toEqual([]);
  });
});
