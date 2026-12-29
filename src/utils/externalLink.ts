export type ExternalLinkPlatform =
  | "telegram"
  | "youtube"
  | "whatsapp"
  | "web"
  | "email"
  | "phone";

export interface ClassifiedExternalUrl {
  url: string;
  platform: ExternalLinkPlatform;
  schemeType: "http" | "custom";
}

const NATIVE_APP_PLATFORMS = new Set<ExternalLinkPlatform>([
  "telegram",
  "youtube",
  "whatsapp",
]);

/**
 * Strips leading/embedded ASCII control characters that could obfuscate URI schemes.
 */
export function stripControlChars(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) out += value[i];
  }
  return out.trim();
}

export function detectPlatformFromHostname(hostname: string): ExternalLinkPlatform {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  if (
    host === "t.me" ||
    host === "telegram.me" ||
    host === "telegram.dog" ||
    host === "telegram.org" ||
    host.endsWith(".telegram.org")
  ) {
    return "telegram";
  }
  if (
    host === "youtube.com" ||
    host === "youtu.be" ||
    host.endsWith(".youtube.com")
  ) {
    return "youtube";
  }
  if (
    host === "wa.me" ||
    host === "whatsapp.com" ||
    host.endsWith(".whatsapp.com")
  ) {
    return "whatsapp";
  }
  return "web";
}

export function formatPlatformLabel(platform: ExternalLinkPlatform): string {
  switch (platform) {
    case "telegram":
      return "Telegram";
    case "youtube":
      return "YouTube";
    case "whatsapp":
      return "WhatsApp";
    case "email":
      return "Email";
    case "phone":
      return "Phone";
    default:
      return "External Link";
  }
}

export function looksLikeBareDomainUrl(value: string): boolean {
  if (!value || /\s/.test(value)) return false;
  if (value.startsWith("/") || value.startsWith("#") || value.startsWith("?")) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return false;
  const hostPart = value.split(/[/?#]/)[0];
  if (!hostPart || !hostPart.includes(".")) return false;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d{1,5})?$/i.test(hostPart);
}

/**
 * Normalizes and validates an HTTP(S) URL (auto-prepending https:// for bare domains).
 * Kept dependency-free so banners, notifications, and storage helpers share one validator.
 */
export function normalizeExternalHttpUrl(raw?: string | null): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  if (!raw || typeof raw !== "string") {
    return { valid: false, error: "कृपया वैध वेब URL दर्ज करें।" };
  }
  let trimmed = stripControlChars(raw);
  if (!trimmed) {
    return { valid: false, error: "कृपया वैध वेब URL दर्ज करें।" };
  }
  if (trimmed.startsWith("//")) {
    trimmed = `https:${trimmed}`;
  } else if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { valid: false, error: "केवल HTTP या HTTPS URL मान्य हैं।" };
    }
    if (!parsed.hostname || !parsed.hostname.includes(".")) {
      return { valid: false, error: "कृपया मान्य डोमेन नाम (जैसे t.me/channel या rpsc.rajasthan.gov.in) दर्ज करें।" };
    }
    return { valid: true, normalized: parsed.href };
  } catch {
    return { valid: false, error: "अमान्य URL प्रारूप दर्ज किया गया है।" };
  }
}

/**
 * Validates and classifies an external link (HTTP/HTTPS, bare domain like `t.me/...`,
 * protocol-relative `//...`, or safe app schemes `tg://`, `whatsapp://`, `mailto:`, `tel:`).
 * Rejects dangerous schemes (`javascript:`, `data:`, `vbscript:`, `file:`) and relative paths.
 */
export function classifyExternalUrl(rawUrl?: string | null): ClassifiedExternalUrl | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const cleaned = stripControlChars(rawUrl);
  if (!cleaned || cleaned.toLowerCase() === "none") return null;

  if (/^tg:\/\//i.test(cleaned)) {
    if (!/^tg:\/\/[a-z0-9_.-]+/i.test(cleaned)) return null;
    return { url: cleaned, platform: "telegram", schemeType: "custom" };
  }
  if (/^whatsapp:\/\//i.test(cleaned)) {
    if (!/^whatsapp:\/\/[a-z0-9_.-]+/i.test(cleaned)) return null;
    return { url: cleaned, platform: "whatsapp", schemeType: "custom" };
  }
  if (/^mailto:/i.test(cleaned)) {
    const addr = cleaned.slice("mailto:".length).split("?")[0].trim();
    if (!addr || !addr.includes("@")) return null;
    return { url: cleaned, platform: "email", schemeType: "custom" };
  }
  if (/^tel:/i.test(cleaned)) {
    const digits = cleaned.slice("tel:".length).replace(/\D/g, "");
    if (digits.length < 5) return null;
    return { url: cleaned, platform: "phone", schemeType: "custom" };
  }

  // Reject any other explicit non-HTTP(S) scheme
  const hasExplicitScheme = /^[a-z][a-z0-9+.-]*:/i.test(cleaned);
  if (hasExplicitScheme && !/^https?:\/\//i.test(cleaned)) {
    return null;
  }

  // Reject root-relative/query/hash internal paths
  if (
    !cleaned.startsWith("//") &&
    (cleaned.startsWith("/") || cleaned.startsWith("#") || cleaned.startsWith("?"))
  ) {
    return null;
  }

  if (
    cleaned.startsWith("//") ||
    /^https?:\/\//i.test(cleaned) ||
    looksLikeBareDomainUrl(cleaned)
  ) {
    const check = normalizeExternalHttpUrl(cleaned);
    if (!check.valid || !check.normalized) return null;
    try {
      const parsed = new URL(check.normalized);
      return {
        url: check.normalized,
        platform: detectPlatformFromHostname(parsed.hostname),
        schemeType: "http",
      };
    } catch {
      return null;
    }
  }

  return null;
}

function triggerAnchorNavigation(url: string, newTab: boolean): boolean {
  if (typeof document === "undefined") return false;
  try {
    const link = document.createElement("a");
    link.href = url;
    link.rel = "noopener noreferrer";
    if (newTab) link.target = "_blank";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

function isCapacitorNative(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return Boolean(cap?.isNativePlatform?.());
  } catch {
    return false;
  }
}

/**
 * Opens a validated external URL across Web and Capacitor Android/iOS.
 *
 * Important spec note: `window.open(url, target, "noopener,noreferrer")` ALWAYS
 * returns `null` in spec-compliant browsers and Chromium WebView even when the
 * navigation succeeds. Do NOT treat a `null` return value as failure and launch
 * a second tab / Chrome Custom Tab on top of the first handoff.
 */
export function openExternalUrl(rawUrl?: string | null): boolean | Promise<boolean> {
  const classified = classifyExternalUrl(rawUrl);
  if (!classified) return false;
  if (typeof window === "undefined") return false;

  const { url, platform, schemeType } = classified;

  if (isCapacitorNative()) {
    const preferSystemApp = schemeType === "custom" || NATIVE_APP_PLATFORMS.has(platform);
    if (preferSystemApp) {
      // On Capacitor Android, _system triggers Bridge.launchIntent -> Intent.ACTION_VIEW,
      // opening Telegram / YouTube / WhatsApp / mailto / tel directly without forcing Custom Tabs.
      try {
        window.open(url, "_system", "noopener,noreferrer");
        return true;
      } catch {
        // Fall through to anchor / Browser fallback only if window.open throws
      }
      if (schemeType === "custom") {
        return triggerAnchorNavigation(url, false);
      }
    }

    return import("@capacitor/browser")
      .then(({ Browser }) => Browser.open({ url }))
      .then(() => true)
      .catch(() => {
        try {
          window.open(url, "_system", "noopener,noreferrer");
          return true;
        } catch {
          return triggerAnchorNavigation(url, false);
        }
      });
  }

  // Web: synchronous inside click gesture to preserve user activation and avoid popup blockers
  if (schemeType === "custom") {
    return triggerAnchorNavigation(url, false);
  }
  try {
    window.open(url, "_blank", "noopener,noreferrer");
    return true;
  } catch {
    return triggerAnchorNavigation(url, true);
  }
}
