import type { MonetizationTabId } from "./monetization/MonetizationHub";

export type AdminPillar =
  | "dashboard"
  | "academic"
  | "tests"
  | "students"
  | "comms"
  | "revenue"
  | "app_control"
  | "system";

export type CommsTabId = "banners" | "notifications" | "inbox";
export type RevenueTabId = MonetizationTabId | "plans";
export type AppControlTabId = "status" | "modules" | "updates";
export type SystemTabId = "ai" | "admob" | "staff" | "backup";

export function resolvePillarAndSubTab(input: string | null): { pillar: AdminPillar; subTab?: string } {
  if (!input) return { pillar: "dashboard", subTab: "overview" };
  const raw = input.toLowerCase().trim();

  switch (raw) {
    case "syllabus":
      return { pillar: "academic", subTab: "syllabus" };
    case "questions":
      return { pillar: "academic", subTab: "questions" };
    case "import":
      return { pillar: "academic", subTab: "import" };
    case "content-health":
    case "health":
      return { pillar: "academic", subTab: "qa" };
    case "reports":
    case "doubts":
      return { pillar: "academic", subTab: "doubts" };
    case "tests":
    case "mocks":
      return { pillar: "tests", subTab: "live" };
    case "battles":
    case "scheduled_battles":
    case "live_battles":
      return { pillar: "tests", subTab: "battles" };
    case "users":
    case "students":
      return { pillar: "students" };
    case "content":
    case "news":
    case "articles":
      return { pillar: "comms", subTab: "banners" };
    case "banners":
      return { pillar: "comms", subTab: "banners" };
    case "notifications":
    case "alerts":
    case "broadcast":
    case "push":
    case "app_notifications":
      return { pillar: "comms", subTab: "notifications" };
    case "messages":
    case "inbox":
      return { pillar: "comms", subTab: "inbox" };
    case "editorial":
      return { pillar: "comms", subTab: "banners" };
    case "revenue":
    case "vip":
    case "premium":
    case "payments":
    case "payment":
    case "orders":
      return { pillar: "revenue", subTab: "overview" };
    case "plans":
      return { pillar: "revenue", subTab: "plans" };
    case "app_control":
    case "app_status":
    case "app_layout":
    case "app_limits":
      return { pillar: "app_control", subTab: "status" };
    case "app_modules":
      return { pillar: "app_control", subTab: "modules" };
    case "app_updates":
      return { pillar: "app_control", subTab: "updates" };
    case "integrations":
    case "ai":
    case "tokens":
      return { pillar: "system", subTab: "ai" };
    case "ads":
    case "admob":
      return { pillar: "system", subTab: "admob" };
    case "settings":
      return { pillar: "app_control", subTab: "status" };
    case "features":
      return { pillar: "app_control", subTab: "modules" };
    case "supabase":
    case "database":
      return { pillar: "system", subTab: "backup" };
    case "staff":
    case "team":
      return { pillar: "system", subTab: "staff" };
    case "backup":
    case "backups":
      return { pillar: "system", subTab: "backup" };
    case "dashboard":
    case "academic":
    case "comms":
    case "system":
      return { pillar: raw as AdminPillar };
    default:
      return { pillar: "dashboard", subTab: "overview" };
  }
}
