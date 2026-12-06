/**
 * "原始音频不上传、不保存" — the privacy page says it, so the build must prove it.
 *
 * Checked as two mechanical clauses over `src/**`, because a sentence in prose is
 * only as true as the code that lets it stay true:
 *   1. a Blob constructed from an `audio/*` type never reaches a network call —
 *      not as `fetch(url, { body })`, not as a `Request` body, not appended to a
 *      `FormData`, and not as a direct argument of a transport call;
 *   2. every transcriber/synthesiser worker is built from a *relative module
 *      specifier*, so the model ships with the bundle and runs in the page.
 *      `new Worker("https://…")` would break the sentence quietly, because the
 *      code still reads "worker".
 *
 * Today exactly one audio Blob exists in the app (the room's recording), and it is
 * decoded to PCM in the browser and handed to the local Whisper worker.
 */
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { readRepo, walkRepo } from "./repo-tree";

const AUDIO_TYPE = /['"`]audio\//;

const findTs = () => walkRepo("src", (rel) => /\.(ts|tsx)$/.test(rel));

function assignmentsOf(source: ts.SourceFile, name: string): ts.Expression[] {
  const out: ts.Expression[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name && node.initializer) out.push(node.initializer);
    node.forEachChild(visit);
  };
  visit(source);
  return out;
}

const TRANSPORTS = new Set(["fetch", "Request", "XMLHttpRequest", "sendBeacon"]);

function analyze(label: string, text: string): { audioLeaks: string[]; remoteWorkers: string[]; blobs: number } {
  const source = ts.createSourceFile(label, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const audioLeaks: string[] = [];
  const remoteWorkers: string[] = [];
  let blobs = 0;
  const line = (n: ts.Node) => source.getLineAndCharacterOfPosition(n.getStart(source)).line + 1;

  // names bound to an audio Blob in this file
  const audioNames = new Set<string>();
  const collectBlobs = (node: ts.Node) => {
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "Blob") {
      blobs += 1;
      const typeArg = node.arguments?.[1];
      const isAudio = typeArg ? AUDIO_TYPE.test(typeArg.getText(source)) : AUDIO_TYPE.test(node.getText(source));
      if (isAudio && ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)) {
        audioNames.add(node.parent.name.text);
      }
    }
    node.forEachChild(collectBlobs);
  };
  source.forEachChild(collectBlobs);

  if (audioNames.size) {
    const mark = (node: ts.Node, why: string) => audioLeaks.push(`${label}:${line(node)} ${why}`);
    const visit = (node: ts.Node) => {
      if (ts.isIdentifier(node) && audioNames.has(node.text)) {
        let cur: ts.Node = node;
        while (cur.parent && cur.parent !== source) {
          const parent = cur.parent;
          if (ts.isCallExpression(parent)) {
            const callee = parent.expression.getText(source);
            const isTransport = TRANSPORTS.has(callee) || /\.(post|put|patch|send)$/.test(callee);
            const argIndex = parent.arguments.indexOf(node as ts.Expression);
            const appended = callee.endsWith(".append") || callee === "append";
            if (isTransport && argIndex >= 0) mark(node, "audio Blob passed to a transport call");
            if (appended && argIndex >= 0) mark(node, "audio Blob appended to FormData");
          }
          if (ts.isPropertyAssignment(parent) && parent.name.getText(source) === "body") {
            mark(node, "audio Blob used as a request body");
            break;
          }
          cur = parent;
        }
      }
      node.forEachChild(visit);
    };
    source.forEachChild(visit);
  }

  const visitWorker = (node: ts.Node) => {
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "Worker") {
      const first = node.arguments?.[0];
      const relativeModuleUrl =
        !!first && ts.isNewExpression(first) &&
        ts.isIdentifier(first.expression) && first.expression.text === "URL" &&
        !!first.arguments?.[0] && /^['"`]\./.test(first.arguments[0].getText(source));
      // A string literal worker is inline only when it is genuinely relative: a
      // protocol-relative `//host/x.js` is remote and must not ride along.
      const inlineModule = !!first && ts.isStringLiteral(first) && !/^(?:https?:|file:|\/\/)/.test(first.text);
      // new Worker(URL.createObjectURL(blob)) is the sandbox pattern the code
      // executor uses: the script is generated in this same tab, so it is local.
      const objectUrl =
        !!first && ts.isIdentifier(first) &&
        assignmentsOf(source, first.text).some((init) =>
          ts.isCallExpression(init) && ts.isPropertyAccessExpression(init.expression) &&
          init.expression.name.text === "createObjectURL");
      /**
       * A same-origin public asset (`/workers/x.js`) is local by construction,
       * so it satisfies the same intent as a relative module URL. The 2.0
       * execution sandbox needs one: its engines must stay out of every page
       * chunk, which a bundled `new URL("./x", import.meta.url)` cannot do.
       *
       * Named as a path, not as "any relative string": a protocol-relative
       * `//cdn…` is remote and stays rejected, and an identifier only qualifies
       * when every path it can hold is a `/`-rooted literal — either the
       * variable's own initializer or the entries of a literal path table.
       */
      const isSameOriginAsset = (text: string) => /^\/(?!\/)/.test(text);
      const tableOfPaths = (name: string) =>
        assignmentsOf(source, name).some((init) =>
          ts.isObjectLiteralExpression(init) &&
          init.properties.length > 0 &&
          init.properties.every((p) => ts.isPropertyAssignment(p) && ts.isStringLiteral(p.initializer) && isSameOriginAsset(p.initializer.text)));
      const sameOriginAsset =
        !!first && (
          (ts.isStringLiteral(first) && isSameOriginAsset(first.text)) ||
          (ts.isIdentifier(first) && assignmentsOf(source, first.text).some((init) => ts.isStringLiteral(init) && isSameOriginAsset(init.text))) ||
          ((ts.isElementAccessExpression(first) || ts.isPropertyAccessExpression(first)) &&
            ts.isIdentifier(first.expression) && tableOfPaths(first.expression.text))
        );
      if (!relativeModuleUrl && !inlineModule && !objectUrl && !sameOriginAsset) {
        remoteWorkers.push(`${label}:${line(node)} Worker not built from a relative module URL`);
      }
    }
    node.forEachChild(visitWorker);
  };
  source.forEachChild(visitWorker);

  return { audioLeaks, remoteWorkers, blobs };
}

describe("the probe itself (it must be able to fail)", () => {
  const leakCases: [string, string, number][] = [
    ["fetch body property", 'const blob = new Blob(parts, { type: "audio/webm" });\nawait fetch("/api/x", { method: "POST", body: blob });', 1],
    ["fetch positional", 'const blob = new Blob(parts, { type: "audio/webm" });\nfetch(blob);', 1],
    ["FormData append", 'const blob = new Blob(parts, { type: "audio/webm" });\nconst fd = new FormData();\nfd.append("clip", blob);', 1],
    ["new Request", 'const blob = new Blob(parts, { type: "audio/webm" });\nnew Request("/api/x", { body: blob });', 1],
    ["stays in the browser", 'const blob = new Blob(parts, { type: "audio/webm" });\nconst pcm = await decode(blob);', 0],
    ["a non-audio blob may be sent", 'const blob = new Blob([code], { type: "application/javascript" });\nawait fetch("/api/x", { body: blob });', 0],
  ];
  it.each(leakCases)("reports %s", (_label, body, expected) => {
    expect(analyze("probe.ts", body).audioLeaks).toHaveLength(expected);
  });

  it("names the remote worker and not the local one", () => {
    expect(analyze("probe.ts", 'new Worker("https://cdn.example/whisper.js");').remoteWorkers).toHaveLength(1);
    expect(analyze("probe.ts", 'new Worker(new URL("./workers/w.ts", import.meta.url));').remoteWorkers).toEqual([]);
    // A root-relative same-origin asset is local; a protocol-relative host is not.
    expect(analyze("probe.ts", 'new Worker("/workers/sandbox.js", { type: "module" });').remoteWorkers).toEqual([]);
    expect(analyze("probe.ts", 'new Worker("//cdn.example/sandbox.js");').remoteWorkers).toHaveLength(1);
    expect(
      analyze(
        "probe.ts",
        'const PATHS = { a: "/workers/a.js" };\nnew Worker(PATHS["a"], { type: "module" });'
      ).remoteWorkers
    ).toEqual([]);
    expect(
      analyze(
        "probe.ts",
        'const PATHS = { a: "https://cdn.example/a.js" };\nnew Worker(PATHS["a"]);'
      ).remoteWorkers
    ).toHaveLength(1);
  });

  it("does not flag a Blob it never saw an audio type on", () => {
    const { audioLeaks, blobs } = analyze("probe.ts", 'const b = new Blob([x]);\nawait fetch("/api/y", { body: b });');
    expect(blobs).toBe(1);
    expect(audioLeaks).toEqual([]);
  });
});

describe("src/ keeps raw audio inside the browser", () => {
  const reports = findTs().map((file) => ({ label: file, ...analyze(file, readRepo(file)) }));

  it("finds the audio recording this rule is written about", () => {
    const total = reports.reduce((sum, r) => sum + r.blobs, 0);
    expect(total).toBeGreaterThanOrEqual(3);
  });

  it("no audio Blob reaches a transport call anywhere in src/", () => {
    expect(reports.flatMap((r) => r.audioLeaks)).toEqual([]);
  });

  it("every Worker is built from a relative module URL, so the models run in the page", () => {
    expect(reports.flatMap((r) => r.remoteWorkers)).toEqual([]);
  });

  it("the privacy sentence these clauses protect is still on the page", () => {
    const page = readRepo("src/app/privacy/page.tsx");
    expect(page).toContain("原始音频不上传、不保存");
  });
});
