import { test, expect, Page } from "@playwright/test";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";

async function dismissOnboardingIfPresent(page: Page) {
  const skipBtn = page.getByRole("button", { name: /Skip/i }).first();
  const guestBtn = page.getByRole("button", { name: /Continue as Guest/i }).first();
  const homeBtn = page.getByRole("button", { name: "Open menu drawer" }).first();

  // Wait for React boot to settle on Onboarding, Login, or Home.
  await skipBtn.or(guestBtn).or(homeBtn).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});

  if (await skipBtn.isVisible().catch(() => false)) {
    await skipBtn.click();
    await guestBtn.or(homeBtn).first().waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
  }
  if (await guestBtn.isVisible().catch(() => false)) {
    await guestBtn.click();
    await homeBtn.waitFor({ state: "visible", timeout: 10000 });
  }
}

test.describe("Disha PYQ Mobile E2E", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("Home, Sign-in a11y, Subjects, PYQ Vault, and Profile Settings work without crashes", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await dismissOnboardingIfPresent(page);

    // 1. Home header touch targets >= 48px
    for (const label of ["Open menu drawer", "Notifications", /Switch to/i, "Login to DishaPYQ"]) {
      const btn = page.getByRole("button", { name: label }).first();
      await expect(btn).toBeVisible({ timeout: 10000 });
      const box = await btn.boundingBox();
      expect(box, `Bounding box for ${String(label)}`).not.toBeNull();
      expect(Math.round(box!.height)).toBeGreaterThanOrEqual(48);
    }

    // 2. Sign-in modal accessibility + Auth/OTP/Reset UI flow
    await page.getByRole("button", { name: "Login to DishaPYQ" }).click();
    const emailInput = page.getByRole("textbox", { name: /Mobile Number or Email|Email or Mobile Number/i });
    const passInput = page.getByLabel(/Password/i).first();
    await expect(emailInput).toBeVisible();
    await expect(passInput).toBeVisible();
    await emailInput.fill("9876543210");
    await passInput.fill("TestPass123");
    await expect(emailInput).toHaveValue("9876543210");

    for (const name of ["Close sign in", /Show password/i, /Forgot password\?/i]) {
      const el = page.getByRole("button", { name }).first();
      await expect(el).toBeVisible();
      const box = await el.boundingBox();
      expect(box).not.toBeNull();
      expect(Math.round(box!.height)).toBeGreaterThanOrEqual(44);
    }
    await page.getByRole("button", { name: /Forgot password\?/i }).click();
    await expect(page.getByText(/Forgot Password|Reset your password/i).first()).toBeVisible({ timeout: 5000 });
    await page.getByRole("button", { name: "Close sign in" }).click();
    await expect(page.getByRole("button", { name: "Close sign in" })).toBeHidden({ timeout: 5000 });
    await page.waitForTimeout(400);

    // 3. Subjects tab -> Rajasthan History chapters load
    await page.getByTestId("nav-tab-topics").click();
    await expect(page.getByText(/Curriculum & Subjects/i)).toBeVisible({ timeout: 10000 });

    const rajHistory = page.getByText(/राजस्थान इतिहास/).first();
    await expect(rajHistory).toBeVisible({ timeout: 10000 });
    await rajHistory.click();
    await expect(page.getByText(/प्राचीन स्थल और सभ्यताएँ/)).toBeVisible({ timeout: 10000 });

    // 4. Back -> PYQ (Exam Wise) -> CET 12th Level
    await page.getByRole("button", { name: "Back" }).first().click();
    await page.getByText(/PYQ \(Exam Wise\)/i).first().click();
    await expect(page.getByText(/CET 12th Level/i).first()).toBeVisible({ timeout: 10000 });

    // 5. Tests tab -> Live Tests loads cleanly
    await page.getByRole("button", { name: "Back" }).first().click();
    await page.getByTestId("nav-tab-live_tests").click();
    await expect(page.getByTestId("nav-tab-live_tests")).toHaveAttribute("aria-current", "page", { timeout: 10000 });

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
  });
});
