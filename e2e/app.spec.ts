import { test, expect } from "@playwright/test";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:4173";

test.describe("Disha PYQ Mobile E2E", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("Mandatory Login screen a11y, mode switches, and public legal routes work without crashes", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });

    // 1. Mandatory Login Gate renders cleanly (guest mode removed)
    const emailInput = page.getByLabel(/Mobile Number or Email|Email or Mobile Number/i).first();
    const passInput = page.getByLabel(/^Password$/i).first();
    const loginBtn = page.getByRole("button", { name: /^Login$/i }).first();

    await expect(page.getByText("Welcome Back").first()).toBeVisible({ timeout: 15000 });
    await expect(emailInput).toBeVisible({ timeout: 10000 });
    await expect(passInput).toBeVisible({ timeout: 10000 });
    await expect(loginBtn).toBeVisible({ timeout: 10000 });

    // 2. Interactive inputs & password visibility toggle
    await emailInput.fill("9876543210");
    await passInput.fill("TestPass123");
    await expect(emailInput).toHaveValue("9876543210");
    await expect(passInput).toHaveAttribute("type", "password");

    const showPassBtn = page.getByRole("button", { name: /Show password/i }).first();
    await showPassBtn.click();
    await expect(passInput).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: /Hide password/i }).first().click();
    await expect(passInput).toHaveAttribute("type", "password");

    // 3. Touch target accessibility checks (>= 44px secondary, >= 48px primary CTA)
    const primaryBox = await loginBtn.boundingBox();
    expect(primaryBox, "Bounding box for Login button").not.toBeNull();
    expect(Math.round(primaryBox!.height)).toBeGreaterThanOrEqual(48);

    for (const label of [/Show password/i, /Forgot Password\?/i, /Create Account/i]) {
      const btn = page.getByRole("button", { name: label }).first();
      await expect(btn).toBeVisible();
      const box = await btn.boundingBox();
      expect(box, `Bounding box for ${String(label)}`).not.toBeNull();
      expect(Math.round(box!.height)).toBeGreaterThanOrEqual(44);
    }

    // 4. Forgot Password mode switch & return
    await page.getByRole("button", { name: /Forgot Password\?/i }).first().click();
    await expect(page.getByText("Forgot Password").first()).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole("button", { name: /Send Reset Link/i }).first()).toBeVisible();
    await page.getByRole("button", { name: "Back to Login" }).first().click();
    await expect(page.getByText("Welcome Back").first()).toBeVisible({ timeout: 5000 });

    // 5. Create Account mode switch & return
    await page.getByRole("button", { name: /Create Account/i }).first().click();
    await expect(page.getByLabel("Full Name").first()).toBeVisible({ timeout: 5000 });
    await expect(page.getByLabel("Mobile Number").first()).toBeVisible();
    await expect(page.getByLabel("Confirm Password").first()).toBeVisible();
    await page.getByRole("button", { name: /^Login$/i }).first().click();
    await expect(page.getByText("Welcome Back").first()).toBeVisible({ timeout: 5000 });

    // 6. Legal compliance routes remain publicly accessible without login
    const termsLink = page.getByRole("link", { name: "Terms of Service" }).first();
    await expect(termsLink).toBeVisible();
    await termsLink.click();
    await page.waitForURL(/\/terms-of-service/, { timeout: 10000 });
    await expect(page.getByText(/Terms of Service/i).first()).toBeVisible({ timeout: 10000 });

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
  });
});
