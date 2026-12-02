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

export const FEATURES = {
  /** Cloud-only: subscription gates, Stripe checkout and entitlements. */
  paywall: IS_CLOUD,
  /** Open-source default: bring your own provider key. */
  byok: !IS_CLOUD || process.env.BYOK_ALLOWED === "1",
} as const;
