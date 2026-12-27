import type * as React from "react";
import { Gauge, Globe, GraduationCap, TrendingUp } from "lucide-react";
import type { AnalyticsTone } from "./AnalyticsUI";

export interface CloudTelemetrySummary {
  timestamp: string;
  total_students: number;
  active_24h: number;
  total_attempts: number;
  today_attempts: number;
  total_questions: number;
  total_subjects: number;
  total_chapters: number;
  total_tests: number;
  total_submissions: number;
  total_reports: number;
  active_broadcasts: number;
  exam_breakdown: Record<string, number>;
  subject_breakdown: Record<string, number>;
}

export interface SiteDailyRecord {
  date: string;
  total_visits: number;
  unique_visitors: number;
  mobile_visits: number;
  desktop_visits: number;
  logged_in_visits: number;
  guest_visits: number;
  sources: Record<string, number>;
  pages: Record<string, number>;
  hourly_distribution?: Record<string, number>;
  district_distribution?: Record<string, number>;
  app_download_clicks: number;
}

export interface SiteTrafficSummary {
  history: SiteDailyRecord[];
  total_visits: number;
  unique_visitors: number;
  mobile_visits: number;
  desktop_visits: number;
  app_downloads: number;
  hourly_distribution?: Record<string, number>;
  district_distribution?: Record<string, number>;
}

export interface SubjectAnalyticsRow {
  subject: string;
  total_attempts: number;
  avg_score: number;
  weak_pct: number;
  unique_students: number;
}

export interface TrafficTrendBucket {
  key: string;
  label: string;
  visits: number;
}

export type AnalyticsSection = "summary" | "audience" | "learning" | "growth";

export const TELEMETRY_CACHE_KEY = "disha2020_cloud_telemetry_cache";
export const trafficCacheKey = (days: number) => `disha2020_site_traffic_cache_v2_${days}`;

export const ANALYTICS_TABS: { id: AnalyticsSection; label: string; icon: React.ElementType }[] = [
  { id: "summary", label: "Summary", icon: Gauge },
  { id: "audience", label: "Audience", icon: Globe },
  { id: "learning", label: "Learning", icon: GraduationCap },
  { id: "growth", label: "Growth", icon: TrendingUp },
];

export const RANGE_OPTIONS = [7, 30, 90] as const;
export type RangeDays = (typeof RANGE_OPTIONS)[number];

export function resolveInitialTab(value?: string): AnalyticsSection {
  switch (value) {
    case "students":
    case "learning":
      return "learning";
    case "website":
    case "audience":
      return "audience";
    case "heatmap":
      return "learning";
    case "activity":
    case "growth":
      return "growth";
    default:
      return "summary";
  }
}

export function parseLocalDate(value?: string): Date | null {
  if (!value) return null;
  const parts = String(value).split("-").map(Number);
  if (parts.length !== 3 || !parts.every(Number.isFinite)) return null;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function buildTrafficTrend(history: SiteDailyRecord[] | undefined, days: number): TrafficTrendBucket[] {
  if (!Array.isArray(history) || history.length === 0) return [];

  const rows = history
    .map((row) => ({ row, date: parseLocalDate(row.date) }))
    .filter((entry): entry is { row: SiteDailyRecord; date: Date } => Boolean(entry.date));

  if (rows.length === 0) return [];

  if (days <= 7) {
    return rows.map(({ row, date }) => ({
      key: String(row.date),
      label: date.toLocaleDateString("en-IN", { weekday: "short" }),
      visits: Number(row.total_visits) || 0,
    }));
  }

  if (days <= 30) {
    return rows.map(({ row, date }) => ({
      key: String(row.date),
      label: date.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      visits: Number(row.total_visits) || 0,
    }));
  }

  const buckets: TrafficTrendBucket[] = [];
  for (let index = 0; index < rows.length; index += 7) {
    const chunk = rows.slice(index, index + 7);
    const visits = chunk.reduce((sum, entry) => sum + (Number(entry.row.total_visits) || 0), 0);
    const start = chunk[0].date;
    buckets.push({
      key: `${chunk[0].row.date}-${chunk[chunk.length - 1].row.date}`,
      label: start.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      visits,
    });
  }
  return buckets;
}

const DISTRICT_LABELS: Record<string, string> = {
  "जयपुर": "Jaipur",
  "सीकर": "Sikar",
  "कोटा": "Kota",
  "जोधपुर": "Jodhpur",
  "बीकानेर": "Bikaner",
  "अजमेर": "Ajmer",
  "उदयपुर": "Udaipur",
  "अलवर": "Alwar",
  "भीलवाड़ा": "Bhilwara",
  "नागौर": "Nagaur",
  "चूरू": "Churu",
  "झुंझुनू": "Jhunjhunu",
  "बाड़मेर": "Barmer",
  "श्रीगंगानगर": "Sri Ganganagar",
  "हनुमानगढ़": "Hanumangarh",
  "भरतपुर": "Bharatpur",
  "पाली": "Pali",
  "दौसा": "Dausa",
  "टोंक": "Tonk",
};

export function districtLabel(name: string): string {
  const clean = String(name || "").trim();
  if (!clean) return "Unknown";
  if (DISTRICT_LABELS[clean]) return DISTRICT_LABELS[clean];
  if (clean === "दिल्ली / अन्य राज्य") return "Delhi / Other State";
  if (clean === "अन्य राज्य") return "Other State";
  return clean.replace(/\b\w/g, (char) => char.toUpperCase());
}

export function sourceLabel(source: string): string {
  const labels: Record<string, string> = {
    android_app: "Android App",
    direct: "Direct",
    google: "Google",
    telegram: "Telegram",
    whatsapp: "WhatsApp",
    youtube: "YouTube",
    instagram: "Instagram",
    facebook: "Facebook",
    twitter: "Twitter / X",
    linkedin: "LinkedIn",
    bing: "Bing",
    chatgpt: "ChatGPT",
    perplexity: "Perplexity",
  };
  return labels[source] || source.replace(/[_-]+/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

export function sourceTone(source: string): AnalyticsTone {
  if (source === "telegram") return "blue";
  if (source === "whatsapp") return "emerald";
  if (source === "youtube") return "rose";
  if (source === "google") return "purple";
  if (source === "android_app") return "amber";
  return "slate";
}

export function safePercent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}
