import { test, expect } from "@playwright/test";
import { loginAs } from "../helpers";

/**
 * The AI-assisted loop's key path, end to end: the panel exists only in agentic
 * mode, the assistant answers deterministically, an insert reaches the board, and
 * — the part that makes it an instrument rather than a chat box — the audit log
 * records the insert as data.
 *
 * Deliberately shallow on the model side: this spec never waits for a generated
 * follow-up, because the thing under test is the audit plumbing, and a test that
 * needs an LLM to pass is a test that fails for the wrong reason.
 */
test.describe("Agentic (AI-assisted) interview mode", () => {
  test("renders the copilot, inserts its answer, and audits the insert", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(String(e)));

    await loginAs(page);
    await page.goto(
      "/interview?id=test_agentic_audit&testMode=true&interviewMode=agentic&caseId=ds-attribution-simpson",
      { waitUntil: "domcontentloaded" }
    );

    // Classic mode is the default everywhere else; here the panel must exist.
    const panel = page.getByTestId("agentic-copilot-panel");
    await expect(panel).toBeVisible({ timeout: 30000 });
    await expect(panel).toContainText("受控模拟助手");

    // The standby overlay covers the room until the engines report in. Starting
    // it is the same step a candidate takes, and the room is not usable without it.
    const start = page.getByRole("button", { name: /开始面试|强制开始/i }).first();
    await start.waitFor({ state: "visible", timeout: 40000 });
    await start.click();

    await page.getByLabel("向 Copilot 提问").fill("帮我写一条 SQL 看曝光和转化的关系");
    await page.getByTestId("agentic-copilot-ask").click();
    await expect(panel).toContainText("SELECT exposed");

    await page.getByRole("button", { name: /插入编辑器/ }).first().click();
    await expect(page.getByText(/已插入编辑器/)).toBeVisible();

    // Two observations, both from storage rather than from the UI's own claim:
    // the buffer holds the assistant's SQL, and the audit log says who put it there.
    await expect
      .poll(async () =>
        page.evaluate(() => localStorage.getItem("interve_scratchpad_content") ?? "")
      )
      .toContain("FROM campaign_panel");

    const audit = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("interve_copilot_audit_log") ?? "[]")
    );
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ insertedIntoEditor: true, ranAfterInsert: false });
    expect(String(audit[0].replyKind)).toBe("code");

    expect(pageErrors).toEqual([]);
  });

  test("a classic session carries no copilot panel", async ({ page }) => {
    await loginAs(page);
    await page.goto("/interview?id=test_classic&testMode=true&caseId=ds-attribution-simpson", {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByTestId("agentic-copilot-panel")).toHaveCount(0);
  });
});
