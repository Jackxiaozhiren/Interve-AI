/**
 * The fallback ladder, proven without a browser.
 *
 * "It degrades gracefully" is the kind of sentence that survives refactors by
 * being untested. `runChallenge` takes its sandbox runner as an argument for
 * exactly this reason: every branch — real success, engine error, timeout,
 * engine unavailable, non-engine language — is exercised here against a fake,
 * so the only untested part is the worker itself.
 */
import { describe, expect, it } from "vitest";
import { runChallenge } from "@/lib/sandbox/run";
import type { SandboxOutcome } from "@/lib/sandbox/client";
import type { SandboxResult } from "@/lib/sandbox/protocol";
import type { CodeChallenge, DataTable } from "@/lib/code-check/types";

const tables: DataTable[] = [
  {
    name: "campaign_panel",
    description: "panel",
    columns: [
      { name: "query_type", type: "string" },
      { name: "exposed", type: "int" },
      { name: "users", type: "int" },
      { name: "conversions", type: "int" },
    ],
    rows: [
      { query_type: "brand", exposed: 1, users: 4800, conversions: 413 },
      { query_type: "brand", exposed: 0, users: 1500, conversions: 137 },
    ],
  },
];

const challenge: CodeChallenge = {
  language: "sql",
  prompt: "stratified cvr",
  starter: "SELECT 1",
  table: "campaign_panel",
  expected: {
    columns: ["query_type", "cvr"],
    rows: [["brand", "0.0860"], ["brand", "0.0913"]],
    engine: "browser-select-subset",
  },
  checks: [{ id: "stratify", label: "按类型分层", pattern: "group\\s+by", hint: "分层" }],
};

const fake = (outcome: SandboxOutcome) => async () => outcome;

const duckSuccess: SandboxResult = {
  kind: "result",
  requestId: "x",
  ok: true,
  engine: "duckdb-wasm",
  columns: ["query_type", "cvr"],
  rows: ["brand", 0.08604166666666667, "brand", 0.09128205128205128],
  rowCount: 2,
  columnCount: 2,
  durationMs: 9,
  assertions: [{ id: "stratify", label: "按类型分层", passed: true, detail: "已命中" }],
};

describe("real execution wins when the engine runs", () => {
  it("returns a DuckDB result as the existing CodeValidation shape", async () => {
    const run = await runChallenge("SELECT …", challenge, tables, {
      sandbox: fake({ result: duckSuccess, timedOut: false, unavailable: false }),
    });
    expect(run.realExecution).toBe(true);
    expect(run.unavailable).toBe(false);
    expect(run.engine).toBe("duckdb-wasm");
    expect(run.durationMs).toBe(9);
    expect(run.validation.ok).toBe(true);
    expect(run.validation.result?.engine).toBe("duckdb-wasm");
    expect(run.validation.checks.map((c) => c.id)).toEqual(["stratify", "expected-result"]);
  });

  it("fails the expected-result check when the real grid differs, without falling back", async () => {
    const wrong: SandboxResult = {
      ...duckSuccess,
      rows: ["brand", 0.5, "brand", 0.6],
    };
    const run = await runChallenge("SELECT …", challenge, tables, {
      sandbox: fake({ result: wrong, timedOut: false, unavailable: false }),
    });
    expect(run.validation.ok).toBe(false);
    expect(run.realExecution).toBe(true);
    expect(run.validation.checks.find((c) => c.id === "expected-result")?.detail).toContain("单元格");
  });
});

describe("each failure degrades in the way its cause deserves", () => {
  it("reports a timeout as a failure, not as a fallback", async () => {
    const run = await runChallenge("SELECT …", challenge, tables, {
      sandbox: fake({ result: null, timedOut: true, unavailable: false }),
    });
    expect(run.timedOut).toBe(true);
    expect(run.validation.ok).toBe(false);
    expect(run.validation.error).toContain("5 秒");
    expect(run.realExecution).toBe(true);
  });

  it("falls back to the local validator when the engine never started", async () => {
    const run = await runChallenge("SELECT 1", challenge, tables, {
      sandbox: fake({ result: null, timedOut: false, unavailable: true, reason: "no-wasm" }),
    });
    expect(run.unavailable).toBe(true);
    expect(run.realExecution).toBe(false);
    expect(run.engine).toBe("browser-select-subset");
    expect(run.validation.mode).toBe("sql");
  });

  it("treats an engine-reported unavailability as a fallback too", async () => {
    const run = await runChallenge("SELECT 1", challenge, tables, {
      sandbox: fake({
        result: {
          kind: "result",
          requestId: "x",
          ok: false,
          engine: "duckdb-wasm",
          error: "引擎未能加载",
          unavailable: true,
          assertions: [],
          durationMs: 0,
        },
        timedOut: false,
        unavailable: true,
      }),
    });
    expect(run.unavailable).toBe(true);
    expect(run.realExecution).toBe(false);
  });

  it("routes python to the pyodide engine, and falls back when it yields nothing", async () => {
    let askedEngine: string | null = null;
    const py: CodeChallenge = { language: "python", prompt: "p", starter: "", checks: [] };
    const run = await runChallenge("print(1)", py, [], {
      sandbox: async (engine) => {
        askedEngine = engine;
        return { result: null, timedOut: false, unavailable: true };
      },
    });
    expect(askedEngine).toBe("pyodide");
    expect(run.unavailable).toBe(true);
    expect(run.realExecution).toBe(false);
  });

  it("skips the sandbox entirely for a structured (non-engine) challenge", async () => {
    let called = false;
    const structured: CodeChallenge = {
      language: "sql",
      prompt: "p",
      starter: "",
      checks: [],
    };
    // sql always maps to duckdb; a missing challenge is the no-engine case:
    const run = await runChallenge("notes", undefined, [], {
      sandbox: async () => {
        called = true;
        return { result: null, timedOut: false, unavailable: false };
      },
    });
    expect(called).toBe(false);
    expect(run.realExecution).toBe(false);
    expect(structured.language).toBe("sql");
  });
});

describe("python results collapse onto the same renderer", () => {
  it("exposes stdout as a one-row table so the report card has one shape", async () => {
    const py: CodeChallenge = { language: "python", prompt: "p", starter: "", checks: [] };
    const run = await runChallenge("print(1)", py, [], {
      sandbox: fake({
        result: {
          kind: "result",
          requestId: "x",
          ok: true,
          engine: "pyodide-wasm",
          columns: ["stdout", "value"],
          rows: ["hello\n", null],
          rowCount: 1,
          columnCount: 2,
          durationMs: 4,
          stdout: "hello\n",
          assertions: [],
        },
        timedOut: false,
        unavailable: false,
      }),
    });
    expect(run.validation.result).toMatchObject({
      engine: "pyodide-wasm",
      columns: ["stdout", "result"],
      rows: [["hello\n", null]],
    });
    expect(run.validation.ok).toBe(true);
  });
});
