import type { ActiveTab } from "../types";
import { normalizeAndValidateHttpUrl } from "./broadcastNotificationService";
import {
  NOTIFICATION_DEEP_LINK_REGEX,
  getNotificationDestination,
  type NotificationDestinationKey,
} from "./notificationDestinations";
import {
  isKnownTab,
  navigateInApp,
  resolvePathToNavigationState,
  type ParsedNavState,
} from "./routeNavigation";

export type BannerExternalPlatform =
  | "telegram"
  | "youtube"
  | "whatsapp"
  | "web"
  | "email"
  | "phone";

export type ResolvedBannerAction =
  | { kind: "none" }
  | {
      kind: "external";
      url: string;
      platform: BannerExternalPlatform;
      schemeType: "http" | "custom";
    }
  | {
      kind: "internal_path";
      path: string;
      navState: ParsedNavState;
      label: string;
    }
  | {
      kind: "internal_target";
      key: NotificationDestinationKey | ActiveTab;
      isModal: boolean;
      label: string;
    };

export interface BannerActionHandlers {
  onNavigateTab?: (tab: ActiveTab) => void;
  onOpenTarget?: (target: string) => void;
  onNavigatePath?: (path: string) => void;
}

const SAME_ORIGIN_HOSTS = new Set(["dishapyq.online", "www.dishapyq.online"]);
const NATIVE_APP_PLATFORMS = new Set<BannerExternalPlatform>([
  "telegram",
  "youtube",
  "whatsapp",
]);

function stripControlChars(value: string): string {
  // Remove leading/embedded ASCII control characters that could obfuscate schemes.
  let out = "";
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) out += value[i];
  }
  return out.trim();
}

function detectPlatformFromHostname(hostname: string): BannerExternalPlatform {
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

function formatPlatformLabel(platform: BannerExternalPlatform): string {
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

function looksLikeBareDomainUrl(value: string): boolean {
  if (!value || /\s/.test(value)) return false;
  if (value.startsWith("/") || value.startsWith("#") || value.startsWith("?")) return false;
  // Exclude strings with an explicit URI scheme (handled separately)
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return false;
  const hostPart = value.split(/[/?#]/)[0];
  if (!hostPart || !hostPart.includes(".")) return false;
  // Require valid domain labels and an alphabetic TLD of length >= 2
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d{1,5})?$/i.test(hostPart);
}

function resolveInternalPath(rawPath: string): ResolvedBannerAction | null {
  try {
    const parsed = new URL(rawPath, "https://dishapyq.online");
    const openParam = parsed.searchParams.get("open");
    if (parsed.pathname === "/" && openParam) {
      const openSpec = getNotificationDestination(openParam);
      if (openSpec) {
        return {
          kind: "internal_target",
          key: openSpec.key,
          isModal: openSpec.kind === "modal",
          label: openSpec.label,
        };
      }
    }
    const navState = resolvePathToNavigationState(parsed.pathname, parsed.searchParams);
    if (navState.isNotFound || navState.tab === "not_found") {
      return null;
    }
    const fullPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    const destSpec = getNotificationDestination(navState.tab);
    return {
      kind: "internal_path",
      path: fullPath,
      navState,
      label: destSpec ? `${destSpec.label} (${parsed.pathname})` : parsed.pathname,
    };
  } catch {
    return null;
  }
}

/**
 * Classifies a banner's `actionTab` / redirect value into a validated external
 * URL, internal SPA path, internal app tab/modal destination, or `none`.
 */
export function resolveBannerAction(rawAction?: string | null): ResolvedBannerAction {
  if (!rawAction || typeof rawAction !== "string") return { kind: "none" };
  const cleaned = stripControlChars(rawAction);
  if (!cleaned || cleaned.toLowerCase() === "none") return { kind: "none" };

  // 1. Safe custom app/contact schemes
  if (/^tg:\/\//i.test(cleaned)) {
    if (!/^tg:\/\/[a-z0-9_.-]+/i.test(cleaned)) return { kind: "none" };
    return { kind: "external", url: cleaned, platform: "telegram", schemeType: "custom" };
  }
  if (/^whatsapp:\/\//i.test(cleaned)) {
    if (!/^whatsapp:\/\/[a-z0-9_.-]+/i.test(cleaned)) return { kind: "none" };
    return { kind: "external", url: cleaned, platform: "whatsapp", schemeType: "custom" };
  }
  if (/^mailto:/i.test(cleaned)) {
    const addr = cleaned.slice("mailto:".length).split("?")[0].trim();
    if (!addr || !addr.includes("@")) return { kind: "none" };
    return { kind: "external", url: cleaned, platform: "email", schemeType: "custom" };
  }
  if (/^tel:/i.test(cleaned)) {
    const digits = cleaned.slice("tel:".length).replace(/\D/g, "");
    if (digits.length < 5) return { kind: "none" };
    return { kind: "external", url: cleaned, platform: "phone", schemeType: "custom" };
  }

  // 2. Internal `disha://tab/<key>` deep links
  const deepLinkMatch = cleaned.match(NOTIFICATION_DEEP_LINK_REGEX);
  if (deepLinkMatch) {
    const key = deepLinkMatch[1];
    const spec = getNotificationDestination(key);
    if (spec) {
      return {
        kind: "internal_target",
        key: spec.key,
        isModal: spec.kind === "modal",
        label: spec.label,
      };
    }
    const lowerKey = key.toLowerCase();
    if (lowerKey !== "not_found" && isKnownTab(lowerKey)) {
      return {
        kind: "internal_target",
        key: lowerKey,
        isModal: false,
        label: lowerKey,
      };
    }
    return { kind: "none" };
  }

  // 3. Reject any other non-HTTP(S) URI scheme (javascript:, data:, vbscript:, file:, etc.)
  const hasExplicitScheme = /^[a-z][a-z0-9+.-]*:/i.test(cleaned);
  if (hasExplicitScheme && !/^https?:\/\//i.test(cleaned)) {
    return { kind: "none" };
  }

  // 4. Protocol-relative URL (`//t.me/...`) -> treat as HTTPS external URL
  if (cleaned.startsWith("//")) {
    return resolveBannerAction(`https:${cleaned}`);
  }

  // 5. Internal root-relative path (`/live-tests`, `/exam/reet`, `/news/slug`, `/?open=live_battle`)
  if (cleaned.startsWith("/")) {
    return resolveInternalPath(cleaned) || { kind: "none" };
  }

  // 6. Full HTTP(S) URL or bare domain (`t.me/...`, `youtube.com/...`, `youtu.be/...`, `www.*`)
  if (/^https?:\/\//i.test(cleaned) || looksLikeBareDomainUrl(cleaned)) {
    const check = normalizeAndValidateHttpUrl(cleaned);
    if (!check.valid || !check.normalized) return { kind: "none" };
    try {
      const parsed = new URL(check.normalized);
      // Route same-origin DishaPYQ links directly inside the SPA when they match a known page/modal
      if (SAME_ORIGIN_HOSTS.has(parsed.hostname.toLowerCase())) {
        const internal = resolveInternalPath(`${parsed.pathname}${parsed.search}${parsed.hash}`);
        if (internal) return internal;
      }
      return {
        kind: "external",
        url: check.normalized,
        platform: detectPlatformFromHostname(parsed.hostname),
        schemeType: "http",
      };
    } catch {
      return { kind: "none" };
    }
  }

  // 7. Internal destination key / alias (`live_tests`, `pyq_vault`, `live_battle`, `pricing`, etc.)
  const spec = getNotificationDestination(cleaned);
  if (spec) {
    return {
      kind: "internal_target",
      key: spec.key,
      isModal: spec.kind === "modal",
      label: spec.label,
    };
  }

  const lower = cleaned.toLowerCase();
  if (lower !== "not_found" && isKnownTab(lower)) {
    return {
      kind: "internal_target",
      key: lower,
      isModal: false,
      label: lower,
    };
  }

  return { kind: "none" };
}

/**
 * Returns the canonical normalized value suitable for saving in `banners.action_tab`.
 */
export function normalizeBannerActionValue(rawAction?: string | null): string {
  const resolved = resolveBannerAction(rawAction);
  switch (resolved.kind) {
    case "external":
      return resolved.url;
    case "internal_path":
      return resolved.path;
    case "internal_target":
      return resolved.key;
    default:
      return "";
  }
}

/**
 * Human-readable destination summary for Admin lists, previews, and aria-labels.
 */
export function formatBannerActionSummary(rawAction?: string | null): string {
  const resolved = resolveBannerAction(rawAction);
  if (resolved.kind === "none") return "No link";
  if (resolved.kind === "internal_target") return resolved.label;
  if (resolved.kind === "internal_path") return `Route · ${resolved.path}`;
  if (resolved.schemeType === "custom") {
    return `${formatPlatformLabel(resolved.platform)} · ${resolved.url}`;
  }
  try {
    const parsed = new URL(resolved.url);
    const shortHost = parsed.hostname.replace(/^www\./, "");
    const shortPath = parsed.pathname === "/" ? "" : parsed.pathname;
    const combined = `${shortHost}${shortPath}`;
    return `${formatPlatformLabel(resolved.platform)} · ${combined.length > 36 ? `${combined.slice(0, 35)}…` : combined}`;
  } catch {
    return formatPlatformLabel(resolved.platform);
  }
}

export function getBannerActionAriaLabel(
  title: string | undefined,
  rawAction?: string | null
): string | undefined {
  const resolved = resolveBannerAction(rawAction);
  if (resolved.kind === "none") return undefined;
  const baseTitle = (title || "Banner").trim();
  if (resolved.kind === "external") {
    return `${baseTitle} — Opens ${formatPlatformLabel(resolved.platform)}`;
  }
  return `${baseTitle} — Open ${resolved.label}`;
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
 * Web stays strictly synchronous before `window.open` so popup blockers never swallow taps.
 */
export function openBannerExternalUrl(rawUrl?: string | null): boolean | Promise<boolean> {
  const resolved = resolveBannerAction(rawUrl);
  if (resolved.kind !== "external") return false;
  if (typeof window === "undefined") return false;

  const { url, platform, schemeType } = resolved;

  if (isCapacitorNative()) {
    const preferSystemApp = schemeType === "custom" || NATIVE_APP_PLATFORMS.has(platform);
    if (preferSystemApp) {
      try {
        const opened = window.open(url, "_system", "noopener,noreferrer");
        if (opened !== null) return true;
      } catch {
        // Fall through to Capacitor Browser / anchor fallback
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
          const opened = window.open(url, "_system", "noopener,noreferrer");
          if (opened !== null) return true;
        } catch {
          // ignore
        }
        return triggerAnchorNavigation(url, false);
      });
  }

  // Web: synchronous inside click gesture to avoid popup blockers
  if (schemeType === "custom") {
    return triggerAnchorNavigation(url, false);
  }
  try {
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (opened) return true;
  } catch {
    // Fall back to synthetic anchor click below
  }
  return triggerAnchorNavigation(url, true);
}

/**
 * Executes a banner's click action for external URLs, internal `/path` routes,
 * or internal app tabs/modals.
 */
export function executeBannerAction(
  rawAction: string | null | undefined,
  handlers: BannerActionHandlers = {}
): boolean {
  const resolved = resolveBannerAction(rawAction);
  if (resolved.kind === "none") return false;

  if (resolved.kind === "external") {
    void openBannerExternalUrl(resolved.url);
    return true;
  }

  if (resolved.kind === "internal_path") {
    if (handlers.onNavigatePath) {
      handlers.onNavigatePath(resolved.path);
    } else {
      navigateInApp(resolved.path);
    }
    return true;
  }

  // internal_target
  const destSpec = getNotificationDestination(resolved.key);
  if (destSpec && handlers.onOpenTarget) {
    handlers.onOpenTarget(destSpec.key);
    return true;
  }
  if (isKnownTab(resolved.key) && handlers.onNavigateTab) {
    handlers.onNavigateTab(resolved.key);
    return true;
  }
  if (handlers.onOpenTarget) {
    handlers.onOpenTarget(resolved.key);
    return true;
  }
  return false;
}
