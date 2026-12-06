/**
 * The two-way channel between the Copilot panel and the scratchpad.
 *
 * They are siblings in the room's view tree with no shared store, and a prop
 * chain would have to thread through the view model. A named DOM event keeps the
 * dependency one-directional and — more importantly — observable: the audit log
 * records "inserted", "edited", "ran" from the *events that actually happened*,
 * not from a component's belief about what the candidate did.
 */
export const SCRATCHPAD_INSERT_EVENT = "interve:scratchpad-insert";
export const SCRATCHPAD_EDITED_EVENT = "interve:scratchpad-edited";
export const SCRATCHPAD_VALIDATED_EVENT = "interve:scratchpad-validated";

export function insertIntoScratchpad(text: string): void {
  if (typeof window === "undefined" || !text.trim()) return;
  window.dispatchEvent(new CustomEvent<string>(SCRATCHPAD_INSERT_EVENT, { detail: text }));
}

export function announceScratchpadEdited(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SCRATCHPAD_EDITED_EVENT));
}

export function announceScratchpadValidated(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SCRATCHPAD_VALIDATED_EVENT));
}
