import { COMPAT_MODEL_ID, MODEL_IDS } from "@/ai/providers/registry";

/**
 * Open-core mode switch.
 *
 * `opensource` (default): zero paywall, BYOK/local providers, full case bank
 * and demo surface. `cloud`: hosted convenience + subscription wall. The
 * public flag is duplicated as NEXT_PUBLIC_APP_MODE so client components can
 * render the right pricing surface; the server additionally accepts APP_MODE
 * so a deployment that forgets the public mirror still runs in cloud mode.
 */
export type AppMode = "opensource" | "cloud";

export const APP_MODE: AppMode =
  process.env.NEXT_PUBLIC_APP_MODE === "cloud" || process.env.APP_MODE === "cloud"
    ? "cloud"
    : "opensource";

export const IS_CLOUD = APP_MODE === "cloud";

/**
 * What the self-hosted AI lane is actually pointing at.
 *
 * Server-only: `OPENAI_BASE_URL` may carry a private gateway host, so this is
 * never exported to the client bundle. Only the host and the model id are
 * surfaced, which is enough for a self-hoster to confirm the deployment picked
 * up their Ollama instead of silently calling a vendor they have no key for.
 */
export interface SelfHostAiInfo {
  backend: "zhipu" | "openai-compatible" | "gemini" | "openai";
  model: string;
  host: string;
  isLocal: boolean;
}

export function selfHostAi(): SelfHostAiInfo {
  const backend = (() => {
    const explicit = process.env.AI_BACKEND?.trim();
    if (explicit === "openai-compatible" || explicit === "gemini" || explicit === "openai" || explicit === "zhipu") {
      return explicit;
    }
    return "zhipu" as const;
  })();
  const baseUrl = process.env.OPENAI_BASE_URL || "http://localhost:11434/v1";
  let host = baseUrl;
  try {
    host = new URL(baseUrl).host;
  } catch {
    // A malformed URL is reported as written rather than hidden.
  }
  // Model ids come from the registry's single table, never from a copy here.
  const model =
    backend === "openai-compatible"
      ? COMPAT_MODEL_ID
      : backend === "gemini"
        ? MODEL_IDS.geminiFlash
        : backend === "openai"
          ? MODEL_IDS.gpt4o
          : MODEL_IDS.zhipuFlash;
  return {
    backend,
    model,
    host,
    isLocal: /^(localhost|127\.0\.0\.1|0\.0\.0\.0|host\.docker\.internal|ollama)(:|$)/.test(host),
  };
}

export const FEATURES = {
  /** Cloud-only: subscription gates, Stripe checkout and entitlements. */
  paywall: IS_CLOUD,
  /** Open-source default: bring your own provider key. */
  byok: !IS_CLOUD || process.env.BYOK_ALLOWED === "1",
} as const;
