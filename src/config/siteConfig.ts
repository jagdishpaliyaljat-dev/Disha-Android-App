/**
 * Centralized site configuration for DishaPYQ.
 * Single source of truth for site domain, metadata, and search console verification.
 */

function readSiteEnv(key: string): string {
  const metaEnv = (typeof import.meta !== "undefined" && (import.meta as any).env) || undefined;
  if (metaEnv && typeof metaEnv[key] === "string" && metaEnv[key]) {
    return metaEnv[key];
  }
  if (typeof process !== "undefined" && process.env && typeof process.env[key] === "string" && process.env[key]) {
    return process.env[key] as string;
  }
  return "";
}

export const SITE_CONFIG = {
  domain: "https://dishapyq.online",
  siteName: "DishaPYQ",
  hindiName: "DishaPYQ",
  tagline: "Previous Year Questions & Precision Learning",
  englishTagline: "Previous Year Questions & Precision Learning",
  googleSiteVerification: readSiteEnv("VITE_GOOGLE_SITE_VERIFICATION"),
  bingSiteVerification: readSiteEnv("VITE_BING_SITE_VERIFICATION"),
  gaMeasurementId: readSiteEnv("VITE_GA_MEASUREMENT_ID") || "G-4FG18C4EE5",
  telegramChannelUrl: readSiteEnv("VITE_TELEGRAM_CHANNEL_URL") || "https://t.me/disha2020_official",
  youtubeUrl: readSiteEnv("VITE_YOUTUBE_URL"),
  instagramUrl: readSiteEnv("VITE_INSTAGRAM_URL"),
  xUrl: readSiteEnv("VITE_X_URL"),
  vapidPublicKey: readSiteEnv("VITE_VAPID_PUBLIC_KEY") || "BIYcRSVpjKjM34DscUZB8BGLWstM9qqoW_f3ROUBrYSB3VSXeEbhjTTLHxO6fYLR6jVF2f0lwfPrYlCZD7CjD-U",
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

function isLocalOrLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase().trim();
  return (
    !host ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "[::1]" ||
    host.endsWith(".localhost")
  );
}

/**
 * Returns the public web origin for user-facing share and invite links.
 * Never returns localhost, 127.0.0.1, or capacitor:// (used inside Android/iOS WebView).
 */
export function getPublicShareOrigin(): string {
  if (typeof window !== "undefined" && window.location) {
    const { origin, hostname, protocol } = window.location;
    const isHttp = protocol === "https:" || protocol === "http:";
    if (isHttp && !isLocalOrLoopbackHost(hostname) && origin) {
      return origin;
    }
  }
  return SITE_CONFIG.domain;
}

/**
 * Rewrites any localhost/loopback/capacitor share URL to the public production origin,
 * preserving its pathname, query string, and hash.
 */
export function sanitizePublicShareUrl(rawUrl?: string | null): string {
  const fallback = getPublicShareOrigin();
  const trimmed = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    const isHttp = parsed.protocol === "https:" || parsed.protocol === "http:";
    if (!isHttp || isLocalOrLoopbackHost(parsed.hostname)) {
      const pathPart = parsed.pathname === "/" && !parsed.search && !parsed.hash ? "" : parsed.pathname;
      return `${fallback}${pathPart}${parsed.search}${parsed.hash}`;
    }
    return trimmed;
  } catch {
    return trimmed.startsWith("/") ? `${fallback}${trimmed}` : fallback;
  }
}

/**
 * Ensures Open Graph / Twitter share images are always valid public HTTPS/HTTP URLs
 * (rejecting base64 data: URIs which WhatsApp, X, and LinkedIn scrapers drop).
 */
export function resolvePublicOgImageUrl(rawImage?: string | null, origin: string = SITE_CONFIG.domain): string {
  const defaultImg = `${origin}/og-preview.jpg`;
  const trimmed = typeof rawImage === "string" ? rawImage.trim() : "";
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return defaultImg;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith("/")) {
    return `${origin}${trimmed}`;
  }
  return defaultImg;
}
