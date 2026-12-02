import { expect, test } from "@playwright/test";

/**
 * Keyless growth-path smoke test: /demo → data drawer → local validation →
 * Rubric V2 debrief → PNG export → anonymous share page. No auth, no mock API,
 * no model call: if any of those appear in this path the test still passes but
 * the product promise does not, so the zero-network assertion below guards it.
 */
test.describe("Interactive Demo + Scorecard", () => {
  test("delivers a full evidence-grade loop without sign-in", async ({ page }) => {
    const modelCalls: string[] = [];
    page.on("request", (request) => {
      const url = request.url();
      if (url.includes("/api/analyze") || url.includes("/api/interview-chat") || url.includes("/api/billing")) {
        modelCalls.push(url);
      }
    });

    await page.goto("/demo");
    await expect(page.getByRole("heading", { name: /Interactive Demo/ })).toBeVisible();
    await expect(page.getByTestId("data-context-drawer")).toBeVisible();

    await page.getByRole("button", { name: /数据上下文面板/ }).click();
    await expect(page.getByText("weekly_metrics", { exact: true }).first()).toBeVisible();

    await page.getByTestId("demo-validate").click();
    await expect(page.getByTestId("demo-validation-result")).toContainText("校验通过");

    await page.getByLabel("你的回答").fill("I used COUNT(DISTINCT session_id) as the denominator and got 3 purchases per platform after the hotfix.");
    await page.getByTestId("demo-generate").click();
    await expect(page.getByTestId("demo-evaluation")).toBeVisible();
    await expect(page.getByTestId("staff-rewrite-section")).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-scorecard").click(),
    ]);
    expect(download.suggestedFilename()).toContain("scorecard");

    await page.getByTestId("copy-share-link").click();
    const shareUrl = await page.getByLabel("脱敏分享链接").inputValue();
    expect(shareUrl).toContain("/share/");

    await page.goto(shareUrl);
    await expect(page.getByTestId("shared-scorecard")).toBeVisible();
    await expect(page.getByText("最亮眼证据")).toBeVisible();
    expect(modelCalls).toEqual([]);
  });

  test("homepage CTA points at the keyless demo", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("hero-demo-cta")).toHaveAttribute("href", "/demo");
  });
});
