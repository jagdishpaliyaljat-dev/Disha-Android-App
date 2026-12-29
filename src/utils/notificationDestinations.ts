import { ActiveTab } from "../types";
import { classifyExternalUrl, normalizeExternalHttpUrl } from "./externalLink";

export type NotificationModalTarget =
  | "full_exam"
  | "custom_test"
  | "live_battle"
  | "leaderboard"
  | "ai_tutor"
  | "search"
  | "pdf_export"
  | "settings"
  | "premium_modal";

export type NotificationDestinationKey =
  | "home"
  | "topics"
  | "pyq_vault"
  | "wrong"
  | "ai_notes"
  | "live_tests"
  | "test_series"
  | "full_exam"
  | "custom_test"
  | "live_battle"
  | "leaderboard"
  | "news"
  | "current_affairs"
  | "analyzer"
  | "ai_tutor"
  | "search"
  | "pdf_export"
  | "analytics"
  | "notifications"
  | "profile"
  | "settings"
  | "pricing"
  | "checkout"
  | "premium_modal"
  | "about"
  | "contact"
  | "privacy-policy"
  | "terms-of-service"
  | "disclaimer";

export type TapActionTarget = "none" | NotificationDestinationKey | "custom_url";

export interface NotificationDestinationSpec {
  key: NotificationDestinationKey;
  label: string;
  actionLabel: string;
  group: string;
  kind: "tab" | "modal";
  tab?: ActiveTab;
  modal?: NotificationModalTarget;
  webPath: string;
  featureKey?: string;
}

export interface NotificationDestinationGroup {
  label: string;
  items: NotificationDestinationSpec[];
}

/**
 * Matches internal app deep links such as `disha://tab/live_tests` or
 * hyphenated routes like `disha://tab/privacy-policy`.
 */
export const NOTIFICATION_DEEP_LINK_REGEX = /^disha:\/\/tab\/([a-z0-9_-]+)$/i;

export const NOTIFICATION_DESTINATION_GROUPS: readonly NotificationDestinationGroup[] = [
  {
    label: "Core Study & Practice",
    items: [
      {
        key: "home",
        label: "Home Dashboard",
        actionLabel: "Open Home",
        group: "Core Study & Practice",
        kind: "tab",
        tab: "home",
        webPath: "/",
      },
      {
        key: "topics",
        label: "Subjects & Topics (Practice)",
        actionLabel: "Open Practice",
        group: "Core Study & Practice",
        kind: "tab",
        tab: "topics",
        webPath: "/topics",
      },
      {
        key: "pyq_vault",
        label: "PYQ Vault (Official Papers)",
        actionLabel: "Open PYQ Vault",
        group: "Core Study & Practice",
        kind: "tab",
        tab: "pyq_vault",
        webPath: "/pyq-vault",
        featureKey: "pyq_vault",
      },
      {
        key: "wrong",
        label: "Mistakes & Revision / Bookmarks",
        actionLabel: "Open Revision",
        group: "Core Study & Practice",
        kind: "tab",
        tab: "wrong",
        webPath: "/wrong",
      },
      {
        key: "ai_notes",
        label: "AI Video Notes",
        actionLabel: "Open AI Video Notes",
        group: "Core Study & Practice",
        kind: "tab",
        tab: "ai_notes",
        webPath: "/ai-notes",
        featureKey: "ai_video_notes",
      },
    ],
  },
  {
    label: "Tests & Competitions",
    items: [
      {
        key: "live_tests",
        label: "Live Mock Tests",
        actionLabel: "Take Mock Test",
        group: "Tests & Competitions",
        kind: "tab",
        tab: "live_tests",
        webPath: "/live-tests",
        featureKey: "live_tests",
      },
      {
        key: "test_series",
        label: "Test Series",
        actionLabel: "Open Test Series",
        group: "Tests & Competitions",
        kind: "tab",
        tab: "test_series",
        webPath: "/test-series",
        featureKey: "test_series",
      },
      {
        key: "full_exam",
        label: "Full Exam Simulator (Modal)",
        actionLabel: "Start Full Exam",
        group: "Tests & Competitions",
        kind: "modal",
        modal: "full_exam",
        webPath: "/?open=full_exam",
      },
      {
        key: "custom_test",
        label: "20-20 Custom Test Builder (Modal)",
        actionLabel: "Create Custom Test",
        group: "Tests & Competitions",
        kind: "modal",
        modal: "custom_test",
        webPath: "/?open=custom_test",
        featureKey: "custom_test",
      },
      {
        key: "live_battle",
        label: "1v1 Live Quiz Battle (Modal)",
        actionLabel: "Join 1v1 Battle",
        group: "Tests & Competitions",
        kind: "modal",
        modal: "live_battle",
        webPath: "/?open=live_battle",
        featureKey: "live_battle",
      },
      {
        key: "leaderboard",
        label: "Weekly Leaderboard (Modal)",
        actionLabel: "View Leaderboard",
        group: "Tests & Competitions",
        kind: "modal",
        modal: "leaderboard",
        webPath: "/?open=leaderboard",
        featureKey: "leaderboard",
      },
    ],
  },
  {
    label: "Exam, News & AI Tools",
    items: [
      {
        key: "news",
        label: "News & Articles",
        actionLabel: "Read News",
        group: "Exam, News & AI Tools",
        kind: "tab",
        tab: "news",
        webPath: "/news",
        featureKey: "news_articles",
      },
      {
        key: "current_affairs",
        label: "Current Affairs",
        actionLabel: "Open Current Affairs",
        group: "Exam, News & AI Tools",
        kind: "tab",
        tab: "current_affairs",
        webPath: "/current-affairs",
        featureKey: "news_articles",
      },
      {
        key: "analyzer",
        label: "Paper & OMR Scanner",
        actionLabel: "Open Scanner",
        group: "Exam, News & AI Tools",
        kind: "tab",
        tab: "analyzer",
        webPath: "/analyzer",
        featureKey: "omr_scanner",
      },
      {
        key: "ai_tutor",
        label: "Disha AI Tutor / Doubt Solver (Modal)",
        actionLabel: "Ask Disha AI",
        group: "Exam, News & AI Tools",
        kind: "modal",
        modal: "ai_tutor",
        webPath: "/?open=ai_tutor",
        featureKey: "disha_ai",
      },
      {
        key: "search",
        label: "Global Search (Modal)",
        actionLabel: "Open Search",
        group: "Exam, News & AI Tools",
        kind: "modal",
        modal: "search",
        webPath: "/?open=search",
      },
      {
        key: "pdf_export",
        label: "PDF Download & Export (Modal)",
        actionLabel: "Export PDF",
        group: "Exam, News & AI Tools",
        kind: "modal",
        modal: "pdf_export",
        webPath: "/?open=pdf_export",
        featureKey: "pdf_export",
      },
    ],
  },
  {
    label: "Account & Progress",
    items: [
      {
        key: "analytics",
        label: "Performance Analytics",
        actionLabel: "View Analytics",
        group: "Account & Progress",
        kind: "tab",
        tab: "analytics",
        webPath: "/analytics",
      },
      {
        key: "notifications",
        label: "Notifications Inbox",
        actionLabel: "View Alerts",
        group: "Account & Progress",
        kind: "tab",
        tab: "notifications",
        webPath: "/notifications",
      },
      {
        key: "profile",
        label: "Profile & Account",
        actionLabel: "Open Profile",
        group: "Account & Progress",
        kind: "tab",
        tab: "profile",
        webPath: "/profile",
      },
      {
        key: "settings",
        label: "App Settings (Modal)",
        actionLabel: "Open Settings",
        group: "Account & Progress",
        kind: "modal",
        modal: "settings",
        webPath: "/?open=settings",
      },
    ],
  },
  {
    label: "VIP & Membership",
    items: [
      {
        key: "pricing",
        label: "Pricing / VIP Plans",
        actionLabel: "View VIP Plans",
        group: "VIP & Membership",
        kind: "tab",
        tab: "pricing",
        webPath: "/pricing",
      },
      {
        key: "checkout",
        label: "Checkout Page",
        actionLabel: "Go to Checkout",
        group: "VIP & Membership",
        kind: "tab",
        tab: "checkout",
        webPath: "/checkout",
      },
      {
        key: "premium_modal",
        label: "VIP Upgrade Popup (Modal)",
        actionLabel: "Upgrade to VIP",
        group: "VIP & Membership",
        kind: "modal",
        modal: "premium_modal",
        webPath: "/?open=premium_modal",
      },
    ],
  },
  {
    label: "Info & Legal Pages",
    items: [
      {
        key: "about",
        label: "About Us",
        actionLabel: "About Disha PYQ",
        group: "Info & Legal Pages",
        kind: "tab",
        tab: "about",
        webPath: "/about",
      },
      {
        key: "contact",
        label: "Contact Us / Support",
        actionLabel: "Contact Support",
        group: "Info & Legal Pages",
        kind: "tab",
        tab: "contact",
        webPath: "/contact",
      },
      {
        key: "privacy-policy",
        label: "Privacy Policy",
        actionLabel: "Privacy Policy",
        group: "Info & Legal Pages",
        kind: "tab",
        tab: "privacy-policy",
        webPath: "/privacy-policy",
      },
      {
        key: "terms-of-service",
        label: "Terms of Service",
        actionLabel: "Terms of Service",
        group: "Info & Legal Pages",
        kind: "tab",
        tab: "terms-of-service",
        webPath: "/terms-of-service",
      },
      {
        key: "disclaimer",
        label: "Disclaimer",
        actionLabel: "View Disclaimer",
        group: "Info & Legal Pages",
        kind: "tab",
        tab: "disclaimer",
        webPath: "/disclaimer",
      },
    ],
  },
] as const;

export const NOTIFICATION_DESTINATIONS: Record<
  NotificationDestinationKey,
  NotificationDestinationSpec
> = NOTIFICATION_DESTINATION_GROUPS.reduce(
  (acc, group) => {
    for (const item of group.items) {
      acc[item.key] = item;
    }
    return acc;
  },
  {} as Record<NotificationDestinationKey, NotificationDestinationSpec>
);

export const ALL_NOTIFICATION_DESTINATION_KEYS: readonly NotificationDestinationKey[] =
  NOTIFICATION_DESTINATION_GROUPS.flatMap((g) => g.items.map((i) => i.key));

/**
 * Legacy route aliases kept for backwards compatibility with older campaigns,
 * smart notification templates, and previously sent direct notifications.
 */
export const LEGACY_DESTINATION_ALIASES: Readonly<
  Record<string, NotificationDestinationKey>
> = {
  revision: "wrong",
  merit_rank: "analytics",
  membership: "pricing",
  bookmarks: "wrong",
  practice: "topics",
  stats: "analytics",
  performance: "analytics",
  scan: "analyzer",
  "paper-scan": "analyzer",
  alerts: "notifications",
  account: "profile",
  "about-us": "about",
  "contact-us": "contact",
  privacy: "privacy-policy",
  terms: "terms-of-service",
  "live-tests": "live_tests",
  "pyq-vault": "pyq_vault",
  "test-series": "test_series",
  "current-affairs": "current_affairs",
  "ai-notes": "ai_notes",
  "video-notes": "ai_notes",
  "full-exam": "full_exam",
  "custom-test": "custom_test",
  "live-battle": "live_battle",
  "ai-tutor": "ai_tutor",
  "pdf-export": "pdf_export",
  "premium-modal": "premium_modal",
};

/**
 * Resolves any destination key or legacy alias into its canonical spec.
 */
export function getNotificationDestination(
  rawKey?: string | null
): NotificationDestinationSpec | null {
  if (!rawKey || typeof rawKey !== "string") return null;
  const clean = rawKey.trim().toLowerCase();
  if (!clean || clean === "none" || clean === "custom_url") return null;
  if (clean in NOTIFICATION_DESTINATIONS) {
    return NOTIFICATION_DESTINATIONS[clean as NotificationDestinationKey];
  }
  const alias = LEGACY_DESTINATION_ALIASES[clean];
  if (alias && alias in NOTIFICATION_DESTINATIONS) {
    return NOTIFICATION_DESTINATIONS[alias];
  }
  return null;
}

export function isValidNotificationModalTarget(
  rawKey?: string | null
): rawKey is NotificationModalTarget {
  const spec = getNotificationDestination(rawKey);
  return Boolean(spec && spec.kind === "modal" && spec.modal);
}

/**
 * Builds the `actionUrl` sent to FCM, Web Push, and `user_direct_notifications`.
 */
export function buildNotificationDeepLink(
  target: TapActionTarget,
  customUrl?: string
): string | undefined {
  if (target === "none") return undefined;
  if (target === "custom_url") {
    const trimmed = (customUrl || "").trim();
    if (!trimmed) return undefined;
    const classified = classifyExternalUrl(trimmed);
    if (classified) return classified.url;
    const check = normalizeExternalHttpUrl(trimmed);
    return check.valid ? check.normalized : undefined;
  }
  const spec = getNotificationDestination(target);
  return spec ? `disha://tab/${spec.key}` : undefined;
}

export type ParsedNotificationDeepLink =
  | { kind: "external"; url: string }
  | {
      kind: "destination";
      key: NotificationDestinationKey;
      spec: NotificationDestinationSpec;
    }
  | { kind: "none" };

/**
 * Parses an incoming `actionUrl` or raw destination key into a validated
 * external URL (HTTP/HTTPS, bare domain, `tg://`, `whatsapp://`, `mailto:`, `tel:`)
 * or internal app destination spec.
 */
export function parseNotificationDeepLink(
  rawUrl?: string | null
): ParsedNotificationDeepLink {
  if (!rawUrl || typeof rawUrl !== "string") return { kind: "none" };
  const trimmed = rawUrl.trim();
  if (!trimmed) return { kind: "none" };

  const deepLinkMatch = trimmed.match(NOTIFICATION_DEEP_LINK_REGEX);
  if (deepLinkMatch) {
    const spec = getNotificationDestination(deepLinkMatch[1]);
    return spec ? { kind: "destination", key: spec.key, spec } : { kind: "none" };
  }

  const external = classifyExternalUrl(trimmed);
  if (external) {
    return { kind: "external", url: external.url };
  }

  const spec = getNotificationDestination(trimmed);
  if (spec) {
    return { kind: "destination", key: spec.key, spec };
  }

  return { kind: "none" };
}

/**
 * Maps any internal destination key (or legacy alias) to its canonical web path
 * (for PWA / Web Push service worker navigation).
 */
export function notificationDestinationToWebPath(
  rawKey?: string | null
): string {
  const spec = getNotificationDestination(rawKey);
  return spec ? spec.webPath : "/";
}

/**
 * Builds the `actionPayload` stored on broadcasts and in-app notifications.
 * Preserves `tab` for tab targets (backwards compatible) and sets `modal` +
 * `target` for modal overlays.
 */
export function getActionDataForTarget(
  target: NotificationDestinationKey
): { tab?: ActiveTab; modal?: NotificationModalTarget; target: NotificationDestinationKey } {
  const spec = NOTIFICATION_DESTINATIONS[target];
  if (spec.kind === "modal" && spec.modal) {
    return { target: spec.key, modal: spec.modal };
  }
  return { target: spec.key, tab: spec.tab };
}

/**
 * Extracts the destination key from an AppNotification's `actionData` / `actionType`.
 */
export function resolveNotificationActionKey(
  actionType?: string,
  actionData?: { tab?: string; modal?: string; target?: string }
): NotificationDestinationKey | null {
  const candidate =
    actionData?.target || actionData?.modal || actionData?.tab || null;
  const spec = getNotificationDestination(candidate);
  if (spec) return spec.key;
  if (actionType === "open_practice") return "topics";
  if (actionType === "start_test") return "live_tests";
  return null;
}

/**
 * Friendly label for inline notification buttons and confirmation modals.
 */
export function getNotificationDestinationLabel(
  rawKey?: string | null
): string {
  if (rawKey === "none") return "No action (open app)";
  if (rawKey === "custom_url") return "Custom Website URL";
  const spec = getNotificationDestination(rawKey);
  return spec ? spec.label : "Open App";
}

export function getNotificationActionLabel(
  rawKey?: string | null
): string {
  const spec = getNotificationDestination(rawKey);
  return spec ? spec.actionLabel : "View Details";
}
