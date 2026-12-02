/**
 * V3 Phase 1: the formal interview sends the same bounded code-validation
 * evidence as /demo. These arms cover the two submission shapes (with and
 * without a codeChallenge) and the hostile-payload direction: a stored
 * validation is untrusted localStorage input, never a trusted green check.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { primaryCaseForTrack } from "@/lib/case-bank";
import {
  buildCodeValidationEnvelope,
  sanitizeStoredCodeValidation,
  validateCode,
} from "@/lib/code-check/validator";
import {
  BOARD_KEYS,
  readCodeValidation,
  readReportCodeValidation,
  writeCodeValidation,
  writeReportCodeValidation,
} from "@/lib/interview/board-state";

const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
  },
});

const item = primaryCaseForTrack("ds-strategy");
const challenge = item.codeChallenge!;
const tables = item.tables ?? [];
const code = challenge.starter;

beforeEach(() => store.clear());

describe("buildCodeValidationEnvelope", () => {
  it("includes code evidence when the case carries a codeChallenge", () => {
    const envelope = buildCodeValidationEnvelope(code, challenge, tables);
    expect(envelope).toBeDefined();
    expect(envelope!.text).toContain("Final code");
    expect(envelope!.text).toContain("Local validation: passed");
    expect(envelope!.validation.ok).toBe(true);
    expect(envelope!.validation.checks.some((c) => c.passed)).toBe(true);
  });

  it("omits the field entirely for a concept or whiteboard case", () => {
    expect(buildCodeValidationEnvelope("some notes", undefined, [])).toBeUndefined();
    expect(buildCodeValidationEnvelope(code, undefined, tables, {
      version: 1, code, validation: validateCode(code, challenge, tables), validatedAt: 0,
    })).toBeUndefined();
  });

  it("reuses a stored result only for the exact buffer it validated", () => {
    const stored = {
      version: 1 as const,
      code,
      validation: validateCode(code, challenge, tables),
      validatedAt: 0,
    };
    expect(buildCodeValidationEnvelope(code, challenge, tables, stored)!.validation.ok).toBe(true);
    // Edited code must not inherit the previous green check.
    const edited = "SELECT week FROM weekly_metrics;";
    expect(buildCodeValidationEnvelope(edited, challenge, tables, stored)!.validation.ok).toBe(false);
  });

  it("truncates a malicious oversized payload to the transport bound", () => {
    const hostile = sanitizeStoredCodeValidation({
      version: 1,
      code: "x".repeat(50000),
      validatedAt: Number.MAX_SAFE_INTEGER,
      validation: {
        mode: "sql",
        ok: true,
        checks: Array.from({ length: 500 }, (_, i) => ({
          id: `id-${i}`,
          label: "标签".repeat(1000),
          passed: true,
          detail: "恶意内容".repeat(2000),
        })),
        error: "boom".repeat(5000),
        result: {
          columns: Array.from({ length: 200 }, (_, i) => `col-${i}`),
          rows: Array.from({ length: 200 }, () => Array.from({ length: 100 }, () => "y".repeat(500))),
          engine: "browser-select-subset",
        },
      },
    })!;
    expect(hostile.code.length).toBe(8000);
    expect(hostile.validation.checks.length).toBe(20);
    expect(hostile.validation.checks[0].detail.length).toBe(200);
    expect(hostile.validation.error!.length).toBe(500);
    expect(hostile.validation.result!.rows.length).toBe(8);

    const envelope = buildCodeValidationEnvelope("x".repeat(50000), challenge, tables, hostile, 4000)!;
    expect(envelope.text.length).toBeLessThanOrEqual(4000);
    expect(envelope.text).not.toContain("恶意内容".repeat(3));
  });

  it("rejects values that are not a validation record at all", () => {
    expect(sanitizeStoredCodeValidation(null)).toBeNull();
    expect(sanitizeStoredCodeValidation("passed")).toBeNull();
    expect(sanitizeStoredCodeValidation({ version: 2, code: "x", validation: {} })).toBeNull();
    expect(sanitizeStoredCodeValidation({ version: 1, code: "x", validation: { mode: "js", ok: true, checks: [] } })).toBeNull();
  });
});

describe("board-state validation storage", () => {
  it("round-trips the last validation and the per-report mirror", () => {
    writeCodeValidation(code, validateCode(code, challenge, tables), 1234);
    expect(readCodeValidation()).toMatchObject({ version: 1, code, validatedAt: 1234 });
    expect(store.has(BOARD_KEYS.codeValidation)).toBe(true);

    const record = readCodeValidation()!;
    writeReportCodeValidation("42", record);
    expect(readReportCodeValidation("42")).toEqual(record);
  });

  it("never throws on corrupt storage", () => {
    store.set(BOARD_KEYS.codeValidation, "{not json");
    expect(readCodeValidation()).toBeNull();
    store.set("interve_session_code_validation_7", "[]");
    expect(readReportCodeValidation("7")).toBeNull();
  });
});
