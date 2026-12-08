/**
 * Public case bank smoke: static rendering, URL-driven filters, structured
 * data and the hand-off into the live /demo and /interview flows.
 */
import { expect, test } from "@playwright/test";

test.describe("public case bank", () => {
  test("index filters by track and opens a case with live CTAs", async ({ page }) => {
    await page.goto("/cases");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Big tech interview cases");
    await expect(page.getByTestId("cases-count")).toHaveText("61 of 61 cases");

    await page.getByRole("link", { name: "ML & AI Systems", exact: true }).first().click();
    await expect(page).toHaveURL(/track=ml-ai-systems/);
    await expect(page.getByTestId("cases-count")).toHaveText("13 of 61 cases");

    await page.getByTestId("case-card-ml-ranking-label-leak").click();
    await expect(page).toHaveURL(/\/cases\/ml-ranking-label-leak$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Ranking model with next-click labels");
    await expect(page.getByRole("heading", { name: "Three traps candidates miss" })).toBeVisible();
    await expect(page.getByTestId("case-practice-cta")).toHaveAttribute("href", "/interview?caseId=ml-ranking-label-leak");
    await expect(page.getByTestId("case-demo-cta")).toHaveAttribute("href", "/demo?caseId=ml-ranking-label-leak");

    const structured = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(structured.join(" ")).toContain("LearningResource");
    expect(structured.join(" ")).toContain("BreadcrumbList");
    // The staff benchmark is gated and never shipped in the public HTML.
    expect(await page.content()).not.toContain("I would reject any row whose label_ts");
  });

  test("a caseId hand-off selects that case in the zero-LLM demo", async ({ page }) => {
    await page.goto("/demo?caseId=quant-bh-fdr");
    await expect(page.getByTestId("demo-case-label")).toContainText("Five apparently profitable factors");
  });

  test("both public pages fit a phone viewport", async ({ page }) => {
    // This spec is collected by both the desktop and the phone project; set
    // the viewport explicitly so the reading is a CSS-width measurement, not
    // a property of whichever project happened to pick it up.
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ["/cases", "/cases/ds-attribution-simpson"]) {
      await page.goto(path);
      const geometry = await page.evaluate(() => ({
        visual: window.innerWidth,
        scroll: document.documentElement.scrollWidth,
      }));
      expect(geometry.visual, path).toBe(390);
      expect(geometry.scroll, path).toBeLessThanOrEqual(geometry.visual + 1);
    }
    await expect(page.getByTestId("case-practice-cta")).toBeVisible();
  });
});
