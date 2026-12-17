import { test, expect, Page } from "@playwright/test";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";

async function dismissOnboardingIfPresent(page: Page) {
  const skipBtn = page.getByRole("button", { name: /Skip/i });
  if (await skipBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await skipBtn.click();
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

    // 2. Sign-in modal accessibility: labels + 48px targets
    await page.getByRole("button", { name: "Login to DishaPYQ" }).click();
    await expect(page.getByRole("textbox", { name: /Email or Mobile Number/i })).toBeVisible();
    await expect(page.getByLabel(/Password/i).first()).toBeVisible();

    for (const name of ["Close sign in", /Show password/i, "Forgot password?"]) {
      const el = page.getByRole("button", { name }).first();
      await expect(el).toBeVisible();
      const box = await el.boundingBox();
      expect(box).not.toBeNull();
      expect(Math.round(box!.height)).toBeGreaterThanOrEqual(48);
    }
    await page.getByRole("button", { name: "Close sign in" }).click();
    await expect(page.getByRole("button", { name: "Close sign in" })).toBeHidden({ timeout: 5000 });

    // 3. Profile tab -> App Settings opens & closes
    await page.getByTestId("nav-tab-profile").click();
    await expect(page.getByTestId("nav-tab-profile")).toHaveAttribute("aria-current", "page", { timeout: 5000 });
    expect(pageErrors, `Uncaught page errors after Profile tap: ${pageErrors.join("; ")}`).toEqual([]);
    await expect(page.getByRole("button", { name: "App & Practice Settings" })).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "App & Practice Settings" }).click();
    await expect(page.getByText(/App Settings/i)).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: /DONE/i }).click();

    // 4. Subjects tab -> Rajasthan History chapters load
    await page.getByTestId("nav-tab-topics").click();
    await expect(page.getByText(/Curriculum & Subjects/i)).toBeVisible({ timeout: 10000 });

    const rajHistory = page.getByText(/राजस्थान इतिहास/).first();
    await expect(rajHistory).toBeVisible({ timeout: 10000 });
    await rajHistory.click();
    await expect(page.getByText(/प्राचीन स्थल और सभ्यताएँ/)).toBeVisible({ timeout: 10000 });

    // 5. Back -> PYQ (Exam Wise) -> CET 12th Level
    await page.getByRole("button", { name: "Back" }).first().click();
    await page.getByText(/PYQ \(Exam Wise\)/i).first().click();
    await expect(page.getByText(/CET 12th Level/i).first()).toBeVisible({ timeout: 10000 });

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
  });
});
