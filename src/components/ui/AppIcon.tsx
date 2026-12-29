import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  ClipboardCheck,
  Compass,
  Contrast,
  Crown,
  Download,
  Eraser,
  FileText,
  FileX,
  Flame,
  Globe,
  History,
  Home,
  Info,
  LogOut,
  Mail,
  Moon,
  Newspaper,
  RotateCcw,
  Scan,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Swords,
  Target,
  Trash2,
  Trophy,
  User,
  type LucideIcon,
} from "lucide-react";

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
  | "theme-amoled"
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
  | "website";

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

const VECTOR_ICON_MAP: Record<AppFeatureIconName, LucideIcon> = {
  home: Home,
  subjects: BookOpen,
  tests: Trophy,
  profile: User,
  "disha-ai": Compass,
  settings: Settings,
  notifications: Bell,
  "theme-moon": Moon,
  "theme-sun": Sun,
  "theme-amoled": Contrast,
  "streak-flame": Flame,
  "pyq-vault": History,
  "current-affairs": Newspaper,
  "custom-test": SlidersHorizontal,
  "mistake-bank": FileX,
  "live-battle": Swords,
  "ai-radar": Target,
  "omr-scanner": Scan,
  "vip-crown": Crown,
  "test-series": ClipboardCheck,
  analytics: BarChart3,
  leaderboard: Award,
  "admin-shield": ShieldCheck,
  "install-app": Download,
  "invite-friends": Share2,
  "privacy-shield": Shield,
  "terms-doc": FileText,
  "disclaimer-alert": AlertCircle,
  "about-info": Info,
  "clear-cache": Eraser,
  "sign-out": LogOut,
  "danger-reset": AlertTriangle,
  "reset-progress": RotateCcw,
  "delete-account": Trash2,
  email: Mail,
  website: Globe,
};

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
  // Unified Lucide vector app icons
  "home",
  "subjects",
  "tests",
  "profile",
  "disha-ai",
  "settings",
  "notifications",
  "theme-moon",
  "theme-sun",
  "theme-amoled",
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
];

export function isBrandIcon(name: AppIconName): name is BrandIconName {
  return BRAND_ICON_SET.has(name);
}

export function getAppIconSrc(name: BrandIconName): string {
  return `/assets/icons/brand/${name}.png`;
}

export interface AppIconProps {
  name: AppIconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
  alt?: string;
  loading?: "eager" | "lazy";
}

/**
 * Shared icon renderer for the DishaPYQ User app.
 * - Renders official transparent PNG logos for external brands/social platforms.
 * - Renders crisp, theme-aware Lucide vector icons for all app UI & feature icons.
 */
export const AppIcon: React.FC<AppIconProps> = ({
  name,
  size = 20,
  strokeWidth = 2,
  className = "",
  alt = "",
  loading = "eager",
}) => {
  if (isBrandIcon(name)) {
    return (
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
  }

  const Icon = VECTOR_ICON_MAP[name];
  return (
    <Icon
      width={size}
      height={size}
      strokeWidth={strokeWidth}
      aria-hidden={alt === "" ? true : undefined}
      aria-label={alt !== "" ? alt : undefined}
      className={`shrink-0 select-none pointer-events-none ${className}`}
    />
  );
};
