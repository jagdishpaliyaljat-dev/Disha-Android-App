/**
 * Centralized site configuration for DishaPYQ.
 * Single source of truth for site domain, metadata, and search console verification.
 */

export const SITE_CONFIG = {
  domain: "https://dishapyq.online",
  siteName: "DishaPYQ",
  hindiName: "DishaPYQ",
  tagline: "Previous Year Questions & Precision Learning",
  englishTagline: "Previous Year Questions & Precision Learning",
  googleSiteVerification: process.env.VITE_GOOGLE_SITE_VERIFICATION || "",
  gaMeasurementId: process.env.VITE_GA_MEASUREMENT_ID || "G-4FG18C4EE5",
  telegramChannelUrl: process.env.VITE_TELEGRAM_CHANNEL_URL || "https://t.me/disha2020_official",
};

/**
 * Resolves the absolute site domain URL.
 */
export function getSiteDomain(_req?: { protocol?: string; get?: (header: string) => string | undefined }): string {
  if (typeof window !== "undefined" && window.location && (window.location.hostname.includes("localhost") || window.location.hostname.includes("127.0.0.1"))) {
    return window.location.origin;
  }
  return "https://dishapyq.online";
}
