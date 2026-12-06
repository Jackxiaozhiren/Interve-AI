/**
 * Local persistence for the Copilot audit log.
 *
 * localStorage is untrusted input (a hostile or corrupt payload, another tab,
 * an old shape), so reads are typed, capped and rebuilt — the same rule the code
 * validation store already follows. Entries are append-only while an interview
 * runs; the log is what the evaluator sees, so silently dropping or rewriting a
 * turn would change the score.
 */
import type { CopilotAuditEntry, CopilotReplyKind } from "./types";
import { COPILOT_AUDIT_LIMITS } from "./types";

export const COPILOT_AUDIT_KEY = "interve_copilot_audit_log";

function readRaw(): unknown {
  try {
    const raw = localStorage.getItem(COPILOT_AUDIT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function replyKind(value: unknown): CopilotReplyKind {
  return value === "code" || value === "summary" ? value : "handwave";
}

export function sanitizeAuditEntries(raw: unknown): CopilotAuditEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-COPILOT_AUDIT_LIMITS.maxEntries)
    .flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const entry = item as Record<string, unknown>;
      if (typeof entry.at !== "number" || !Number.isFinite(entry.at)) return [];
      return [{
        id: text(entry.id, 64),
        at: entry.at,
        trapId: text(entry.trapId, 64),
        prompt: text(entry.prompt, COPILOT_AUDIT_LIMITS.maxPromptChars),
        replyKind: replyKind(entry.replyKind),
        reply: text(entry.reply, COPILOT_AUDIT_LIMITS.maxReplyChars),
        insertedIntoEditor: entry.insertedIntoEditor === true,
        ranAfterInsert: entry.ranAfterInsert === true,
        editedAfterInsert: entry.editedAfterInsert === true,
        note: text(entry.note, COPILOT_AUDIT_LIMITS.maxNoteChars),
      }];
    });
}

export function readCopilotAuditLog(): CopilotAuditEntry[] {
  return sanitizeAuditEntries(readRaw());
}

export function writeCopilotAuditLog(entries: CopilotAuditEntry[]): void {
  try {
    localStorage.setItem(
      COPILOT_AUDIT_KEY,
      JSON.stringify(entries.slice(-COPILOT_AUDIT_LIMITS.maxEntries))
    );
  } catch {
    /* storage unavailable — the panel keeps working in memory */
  }
}

export function clearCopilotAuditLog(): void {
  try {
    localStorage.removeItem(COPILOT_AUDIT_KEY);
  } catch {
    /* see writeCopilotAuditLog */
  }
}

/** One new turn, appended. Returns the entry so the panel can mutate its flags. */
export function appendCopilotAuditEntry(
  entry: Omit<CopilotAuditEntry, "id" | "at">
): CopilotAuditEntry {
  const full: CopilotAuditEntry = {
    ...entry,
    id: `turn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: Date.now(),
  };
  writeCopilotAuditLog([...readCopilotAuditLog(), full]);
  return full;
}

/**
 * Attach an observed action to the most recent insert-bearing turn.
 *
 * "Ran after insert" and "edited after insert" are facts about the sequence, not
 * about the prompt, so they are recorded when they happen — the alternative is
 * asking the candidate to self-report, which is exactly the signal being graded.
 */
export function markLatestCopilotTurn(
  patch: Partial<Pick<CopilotAuditEntry, "ranAfterInsert" | "editedAfterInsert" | "note" | "insertedIntoEditor">>
): CopilotAuditEntry[] {
  const entries = readCopilotAuditLog();
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].insertedIntoEditor || patch.insertedIntoEditor) {
      entries[i] = { ...entries[i], ...patch };
      writeCopilotAuditLog(entries);
      return entries;
    }
  }
  return entries;
}
