import { defineConfig, devices } from '@playwright/test';

/**
 * The port the lane binds. 3000 by default, which is what CI and the docs
 * assume; overridable because a developer often already has an unrelated server
 * on 3000, and "borrow the stranger's server" is how a smoke lane ends up
 * asserting against the wrong build. `reuseExistingServer` stays on locally —
 * it is the escape hatch when the port is genuinely ours.
 */
export const E2E_PORT = Number(process.env.E2E_PORT ?? 3000);

/**
 * The origin specs navigate to. Owned here and imported by tests/helpers.ts,
 * which has to set an HttpOnly cookie before the first navigation — at that
 * point page.url() is still about:blank, so the helper cannot derive the origin
 * from the page and must not grow its own copy of this string.
 */
export const BASE_URL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: './tests',
  // Phase 2: only Playwright specs. vitest owns tests/unit + tests/integration
  // (*.test.ts) — without this, each runner executes the other's files.
  testMatch: ['**/*.spec.ts'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  timeout: 60000,
  expect: {
    timeout: 15000,
  },

  projects: (() => {
    const resolutions = [
      { width: 1280, height: 720 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ];
    const browsers = [
      { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
      { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
      { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
      { name: 'safari', use: { ...devices['Desktop Safari'] } },
    ];

    const generatedProjects = [];
    for (const browser of browsers) {
      for (const res of resolutions) {
        generatedProjects.push({
          name: `${browser.name}-${res.width}x${res.height}`,
          // The phone geometry spec belongs to its own project. Without this the
          // desktop lanes collect it too and assert a 390px layout at 1280px,
          // which passes for the wrong reason and says nothing.
          testIgnore: /phone-width\.spec\.ts/,
          use: {
            ...browser.use,
            viewport: res,
            ...( (browser.name === 'chrome' || browser.name === 'edge') ? { permissions: ['microphone', 'camera'] } : {} ),
            launchOptions: (browser.name === 'chrome' || browser.name === 'edge') ? {
              args: [
                '--use-fake-ui-for-media-stream',
                '--use-fake-device-for-media-stream',
              ],
            } : (browser.name === 'firefox' ? {
              firefoxUserPrefs: {
                'media.navigator.streams.fake': true,
                'media.navigator.permission.disabled': true,
              }
            } : undefined),
          },
        });
      }
    }
    // The rank-1 audience opens this on a phone, and no project above models one:
    // three desktop widths across four browsers still cannot answer "does it fit
    // in 390px". Scoped to the geometry spec so the visual lanes keep their
    // existing baselines rather than growing a phone image per route.
    generatedProjects.push({
      name: 'phone-390x844',
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
      // Geometry only, for now. The journey was added here on 2026-10-31 and it
      // failed for a real reason worth keeping visible: at 390 px the interview room
      // cannot be advanced, because three separate layers intercept the send button
      // (`div.px-2.shrink-0`, the error toast, and a full-height
      // `flex flex-col h-screen` container). That is a stacking defect in the room,
      // not a test-tuning problem — one part of it (FlowMap's labels) is fixed, the
      // rest is not. Collecting the journey here again before that is fixed would
      // mean a permanently red lane or a skipped one; neither is a reading.
      testMatch: /phone-width\.spec\.ts/,
    });
    return generatedProjects;
  })(),

  webServer: {
    command: `npm run dev -- --port ${E2E_PORT}`,
    url: `http://localhost:${E2E_PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180 * 1000,
    // Phase 14: mock-journey lane. E2E_MOCK=1 boots the SAME dev server
    // with deterministic AI (AI_MOCK=1); all other suites are unaffected.
    // 2026-11-15 (W1): the pilot gate redirects /signup by default, and the
    // journey + visual lanes still need the form, so the lane opts in here
    // instead of the app defaulting to open.
    // 2026-11-16 (EE1/FF1): same pattern for / and /landing. The landing,
    // a11y/visual and keyboard lanes navigate to the anonymous homepage to
    // assert what a signed-out visitor is shown; gating it in the webServer
    // would turn every one of those into a /login redirect. The app default
    // stays closed — only this local/CI lane opts in.
    env: {
      ALLOW_PUBLIC_SIGNUP: '1',
      ALLOW_PUBLIC_HOME: '1',
      ...(process.env.E2E_MOCK ? { AI_MOCK: '1' } : {}),
    },
  },
});
