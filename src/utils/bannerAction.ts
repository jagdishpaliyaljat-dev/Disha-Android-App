import type { ActiveTab } from "../types";
import {
  classifyExternalUrl,
  formatPlatformLabel,
  openExternalUrl,
  stripControlChars,
  type ExternalLinkPlatform,
} from "./externalLink";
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

export type BannerExternalPlatform = ExternalLinkPlatform;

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

  // 1. Internal `disha://tab/<key>` deep links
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

  // 2. Internal root-relative path (`/live-tests`, `/exam/reet`, `/news/slug`, `/?open=live_battle`)
  if (cleaned.startsWith("/") && !cleaned.startsWith("//")) {
    return resolveInternalPath(cleaned) || { kind: "none" };
  }

  // 3. External URL (HTTP/HTTPS, bare domain like `t.me/...`, `//...`, `tg://`, `whatsapp://`, `mailto:`, `tel:`)
  const external = classifyExternalUrl(cleaned);
  if (external) {
    if (external.schemeType === "http") {
      try {
        const parsed = new URL(external.url);
        if (SAME_ORIGIN_HOSTS.has(parsed.hostname.toLowerCase())) {
          const internal = resolveInternalPath(`${parsed.pathname}${parsed.search}${parsed.hash}`);
          if (internal) return internal;
        }
      } catch {
        return { kind: "none" };
      }
    }
    return {
      kind: "external",
      url: external.url,
      platform: external.platform,
      schemeType: external.schemeType,
    };
  }

  // Reject any remaining non-HTTP(S) URI scheme (javascript:, data:, vbscript:, file:, etc.)
  if (/^[a-z][a-z0-9+.-]*:/i.test(cleaned)) {
    return { kind: "none" };
  }

  // 4. Internal destination key / alias (`live_tests`, `pyq_vault`, `live_battle`, `pricing`, etc.)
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

/**
 * Opens a validated external URL across Web and Capacitor Android/iOS.
 */
export function openBannerExternalUrl(rawUrl?: string | null): boolean | Promise<boolean> {
  const resolved = resolveBannerAction(rawUrl);
  if (resolved.kind !== "external") return false;
  return openExternalUrl(resolved.url);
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
    void openExternalUrl(resolved.url);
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
