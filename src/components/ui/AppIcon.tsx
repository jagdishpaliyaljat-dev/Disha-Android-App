import React from "react";

export type BrandIconName =
  | "play-store"
  | "telegram"
  | "whatsapp"
  | "youtube"
  | "instagram"
  | "x"
  | "facebook"
  | "linkedin";

export type AppFeatureIconName =
  | "home"
  | "subjects"
  | "tests"
  | "profile"
  | "disha-ai"
  | "settings"
  | "notifications"
  | "theme-moon"
  | "theme-sun"
  | "streak-flame"
  | "pyq-vault"
  | "current-affairs"
  | "custom-test"
  | "mistake-bank"
  | "live-battle"
  | "ai-radar"
  | "omr-scanner"
  | "vip-crown"
  | "test-series"
  | "analytics"
  | "leaderboard"
  | "admin-shield"
  | "install-app"
  | "invite-friends"
  | "privacy-shield"
  | "terms-doc"
  | "disclaimer-alert"
  | "about-info"
  | "clear-cache"
  | "sign-out"
  | "danger-reset"
  | "reset-progress"
  | "delete-account"
  | "email"
  | "website"
  | "search"
  | "video-notes"
  | "update-rocket"
  | "star-badge"
  | "check-circle"
  | "error-circle"
  | "paper-scan";

export type AppIconName = BrandIconName | AppFeatureIconName;

const BRAND_ICON_SET: ReadonlySet<AppIconName> = new Set<BrandIconName>([
  "play-store",
  "telegram",
  "whatsapp",
  "youtube",
  "instagram",
  "x",
  "facebook",
  "linkedin",
]);

export const ALL_APP_ICON_NAMES: readonly AppIconName[] = [
  // Official brand logos
  "play-store",
  "telegram",
  "whatsapp",
  "youtube",
  "instagram",
  "x",
  "facebook",
  "linkedin",
  // App feature & navigation icons
  "home",
  "subjects",
  "tests",
  "profile",
  "disha-ai",
  "settings",
  "notifications",
  "theme-moon",
  "theme-sun",
  "streak-flame",
  "pyq-vault",
  "current-affairs",
  "custom-test",
  "mistake-bank",
  "live-battle",
  "ai-radar",
  "omr-scanner",
  "vip-crown",
  "test-series",
  "analytics",
  "leaderboard",
  "admin-shield",
  "install-app",
  "invite-friends",
  "privacy-shield",
  "terms-doc",
  "disclaimer-alert",
  "about-info",
  "clear-cache",
  "sign-out",
  "danger-reset",
  "reset-progress",
  "delete-account",
  "email",
  "website",
  "search",
  "video-notes",
  "update-rocket",
  "star-badge",
  "check-circle",
  "error-circle",
  "paper-scan",
];

export function getAppIconSrc(name: AppIconName): string {
  const folder = BRAND_ICON_SET.has(name) ? "brand" : "app";
  return `/assets/icons/${folder}/${name}.png`;
}

export interface AppIconProps {
  name: AppIconName;
  size?: number;
  className?: string;
  alt?: string;
  loading?: "eager" | "lazy";
}

/**
 * Shared real PNG icon renderer for the DishaPYQ User app.
 * Renders precached transparent PNG assets with explicit dimensions
 * to prevent layout shifts (CLS) on Android WebView and Chrome.
 */
export const AppIcon: React.FC<AppIconProps> = ({
  name,
  size = 22,
  className = "",
  alt = "",
  loading = "eager",
}) => (
  <img
    src={getAppIconSrc(name)}
    width={size}
    height={size}
    alt={alt}
    aria-hidden={alt === "" ? true : undefined}
    loading={loading}
    decoding="async"
    draggable={false}
    style={{ width: size, height: size }}
    className={`shrink-0 select-none object-contain pointer-events-none ${className}`}
  />
);
