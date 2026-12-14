import * as React from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Database,
  Eye,
  Flame,
  Gauge,
  Globe,
  GraduationCap,
  Lightbulb,
  MapPin,
  RefreshCw,
  Search,
  Share2,
  Smartphone,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { Subject } from "../../types";
import { getCombinedSubjects, loadUserQuestionsStore } from "../../utils/questionsStorage";
import { SubjectTopicAccuracyHeatmap } from "./SubjectTopicAccuracyHeatmap";
import { ChartSkeleton, ListRowSkeleton } from "./AdminSkeletonLoaders";
import { AdminUserActivitySection } from "./AdminUserActivitySection";
import {
  AnalyticsCard,
  AnalyticsEmptyState,
  AnalyticsErrorBanner,
  AnalyticsKpiCard,
  AnalyticsProgressBar,
  AnalyticsRangePills,
  AnalyticsTone,
  clampPercent,
  formatCount,
} from "./analytics/AnalyticsUI";

interface CloudTelemetrySummary {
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

interface SiteDailyRecord {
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

interface SiteTrafficSummary {
  history: SiteDailyRecord[];
  total_visits: number;
  unique_visitors: number;
  mobile_visits: number;
  desktop_visits: number;
  app_downloads: number;
  hourly_distribution?: Record<string, number>;
  district_distribution?: Record<string, number>;
}

interface SubjectAnalyticsRow {
  subject: string;
  total_attempts: number;
  avg_score: number;
  weak_pct: number;
  unique_students: number;
}

interface TrafficTrendBucket {
  key: string;
  label: string;
  visits: number;
}

export type AnalyticsSection = "summary" | "audience" | "learning" | "growth";

export interface AdminAnalyticsDashboardProps {
  initialSection?: "students" | "website" | "heatmap" | "activity" | AnalyticsSection;
  subjects?: Subject[];
  onInspectTopic?: (topicId: string, chapterId: string, subjectId: string) => void;
  onNavigateSection?: (section: string) => void;
}

const TELEMETRY_CACHE_KEY = "disha2020_cloud_telemetry_cache";
const trafficCacheKey = (days: number) => `disha2020_site_traffic_cache_v2_${days}`;

const ANALYTICS_TABS: { id: AnalyticsSection; label: string; icon: React.ElementType }[] = [
  { id: "summary", label: "Summary", icon: Gauge },
  { id: "audience", label: "Audience", icon: Globe },
  { id: "learning", label: "Learning", icon: GraduationCap },
  { id: "growth", label: "Growth", icon: TrendingUp },
];

const RANGE_OPTIONS = [7, 30, 90] as const;
type RangeDays = (typeof RANGE_OPTIONS)[number];

function resolveInitialTab(value?: string): AnalyticsSection {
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

function parseLocalDate(value?: string): Date | null {
  if (!value) return null;
  const parts = String(value).split("-").map(Number);
  if (parts.length !== 3 || !parts.every(Number.isFinite)) return null;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return Number.isFinite(date.getTime()) ? date : null;
}

function buildTrafficTrend(history: SiteDailyRecord[] | undefined, days: number): TrafficTrendBucket[] {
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

function districtLabel(name: string): string {
  const clean = String(name || "").trim();
  if (!clean) return "Unknown";
  if (DISTRICT_LABELS[clean]) return DISTRICT_LABELS[clean];
  if (clean === "दिल्ली / अन्य राज्य") return "Delhi / Other State";
  if (clean === "अन्य राज्य") return "Other State";
  return clean.replace(/\b\w/g, (char) => char.toUpperCase());
}

function sourceLabel(source: string): string {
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

function sourceTone(source: string): AnalyticsTone {
  if (source === "telegram") return "blue";
  if (source === "whatsapp") return "emerald";
  if (source === "youtube") return "rose";
  if (source === "google") return "purple";
  if (source === "android_app") return "amber";
  return "slate";
}

function safePercent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

export const AdminAnalyticsDashboard: React.FC<AdminAnalyticsDashboardProps> = ({
  initialSection = "summary",
  subjects,
  onInspectTopic,
  onNavigateSection,
}) => {
  const [activeTab, setActiveTab] = React.useState<AnalyticsSection>(() =>
    resolveInitialTab(initialSection)
  );

  React.useEffect(() => {
    setActiveTab(resolveInitialTab(initialSection));
  }, [initialSection]);

  const [range, setRange] = React.useState<RangeDays>(30);
  const [refreshToken, setRefreshToken] = React.useState(0);

  // Auto-refresh analytics every 45s while the admin panel is visible
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      setRefreshToken((prev) => prev + 1);
    }, 45000);
    return () => window.clearInterval(timer);
  }, []);
  const [lastUpdated, setLastUpdated] = React.useState<Date | null>(null);

  const [telemetry, setTelemetry] = React.useState<CloudTelemetrySummary | null>(null);
  const [telemetryLoading, setTelemetryLoading] = React.useState(true);
  const [telemetryError, setTelemetryError] = React.useState<string | null>(null);
  const [telemetryStale, setTelemetryStale] = React.useState(false);

  const [siteTraffic, setSiteTraffic] = React.useState<SiteTrafficSummary | null>(null);
  const [trafficLoading, setTrafficLoading] = React.useState(false);
  const [trafficError, setTrafficError] = React.useState<string | null>(null);
  const [trafficStale, setTrafficStale] = React.useState(false);

  const [subjectAnalytics, setSubjectAnalytics] = React.useState<SubjectAnalyticsRow[] | null>(null);
  const [subjectsLoading, setSubjectsLoading] = React.useState(false);
  const [subjectsError, setSubjectsError] = React.useState<string | null>(null);

  const [districtQuery, setDistrictQuery] = React.useState("");
  const [showAllDistricts, setShowAllDistricts] = React.useState(false);

  const telemetryRequestKey = React.useRef("");
  const trafficRequestKey = React.useRef("");
  const subjectRequestKey = React.useRef("");

  const subjectNameMap = React.useMemo(() => {
    let list: Subject[] = Array.isArray(subjects) ? subjects : [];
    if (list.length === 0) {
      try {
        list = getCombinedSubjects(loadUserQuestionsStore());
      } catch {
        list = [];
      }
    }

    const map = new Map<string, string>();
    list.forEach((subject) => {
      const display = subject.name || subject.hindiName || subject.id;
      if (subject.id) map.set(subject.id, display);
      if (subject.name) map.set(subject.name, subject.name);
      if (subject.hindiName) map.set(subject.hindiName, subject.hindiName);
    });
    return map;
  }, [subjects]);

  const subjectLabel = React.useCallback(
    (value: string): string => {
      if (!value) return "General";
      const mapped = subjectNameMap.get(value);
      if (mapped) return mapped;
      return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
    },
    [subjectNameMap]
  );

  const fetchTelemetry = React.useCallback(async () => {
    setTelemetryLoading(true);
    setTelemetryError(null);
    setTelemetryStale(false);
    try {
      if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");
      const { data, error } = await supabase.rpc("get_admin_telemetry_summary");
      if (error) throw error;
      if (!data) throw new Error("No telemetry data returned.");
      setTelemetry(data as CloudTelemetrySummary);
      setLastUpdated(new Date());
      try {
        localStorage.setItem(TELEMETRY_CACHE_KEY, JSON.stringify(data));
      } catch {}
    } catch (err: any) {
      let cached: CloudTelemetrySummary | null = null;
      try {
        const raw = localStorage.getItem(TELEMETRY_CACHE_KEY);
        if (raw) cached = JSON.parse(raw) as CloudTelemetrySummary;
      } catch {}
      if (cached) {
        setTelemetry(cached);
        setTelemetryStale(true);
      } else {
        setTelemetryError(err?.message || "Could not load the analytics summary.");
      }
    } finally {
      setTelemetryLoading(false);
    }
  }, []);

  const fetchTraffic = React.useCallback(async () => {
    setTrafficLoading(true);
    setTrafficError(null);
    setTrafficStale(false);
    try {
      if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");
      const { data, error } = await supabase.rpc("get_site_traffic_summary", { p_days: range });
      if (error) throw error;
      const summary = (data || {
        history: [],
        total_visits: 0,
        unique_visitors: 0,
        mobile_visits: 0,
        desktop_visits: 0,
        app_downloads: 0,
      }) as SiteTrafficSummary;
      setSiteTraffic(summary);
      setLastUpdated(new Date());
      try {
        localStorage.setItem(trafficCacheKey(range), JSON.stringify(summary));
      } catch {}
    } catch (err: any) {
      let cached: SiteTrafficSummary | null = null;
      try {
        const raw = localStorage.getItem(trafficCacheKey(range));
        if (raw) cached = JSON.parse(raw) as SiteTrafficSummary;
      } catch {}
      if (cached) {
        setSiteTraffic(cached);
        setTrafficStale(true);
      } else {
        setTrafficError(err?.message || "Could not load website traffic.");
      }
    } finally {
      setTrafficLoading(false);
    }
  }, [range]);

  const fetchSubjects = React.useCallback(async () => {
    setSubjectsLoading(true);
    setSubjectsError(null);
    try {
      if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");
      const { data, error } = await supabase.rpc("get_subject_analytics", { p_days: range });
      if (error) throw error;
      setSubjectAnalytics(Array.isArray(data) ? (data as SubjectAnalyticsRow[]) : []);
      setLastUpdated(new Date());
    } catch (err: any) {
      setSubjectsError(err?.message || "Could not load subject performance.");
    } finally {
      setSubjectsLoading(false);
    }
  }, [range]);

  React.useEffect(() => {
    const key = `telemetry:${refreshToken}`;
    if (telemetryRequestKey.current === key) return;
    telemetryRequestKey.current = key;
    void fetchTelemetry();
  }, [fetchTelemetry, refreshToken]);

  React.useEffect(() => {
    if (activeTab !== "audience") return;
    const key = `traffic:${range}:${refreshToken}`;
    if (trafficRequestKey.current === key) return;
    trafficRequestKey.current = key;
    void fetchTraffic();
  }, [activeTab, fetchTraffic, range, refreshToken]);

  React.useEffect(() => {
    if (activeTab !== "learning") return;
    const key = `subjects:${range}:${refreshToken}`;
    if (subjectRequestKey.current === key) return;
    subjectRequestKey.current = key;
    void fetchSubjects();
  }, [activeTab, fetchSubjects, range, refreshToken]);

  const handleRefresh = React.useCallback(() => {
    setRefreshToken((value) => value + 1);
  }, []);

  const dailyTrend = React.useMemo(
    () => buildTrafficTrend(siteTraffic?.history, range),
    [siteTraffic, range]
  );

  const maxDailyVisits = React.useMemo(
    () => Math.max(1, ...dailyTrend.map((bucket) => bucket.visits)),
    [dailyTrend]
  );

  const aggregatedSources = React.useMemo(() => {
    const map: Record<string, number> = {};
    (siteTraffic?.history || []).forEach((day) => {
      Object.entries(day.sources || {}).forEach(([source, count]) => {
        map[source] = (map[source] || 0) + (Number(count) || 0);
      });
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [siteTraffic]);

  const totalSourcesCount = React.useMemo(
    () => aggregatedSources.reduce((sum, [, count]) => sum + count, 0) || 1,
    [aggregatedSources]
  );

  const aggregatedPages = React.useMemo(() => {
    const map: Record<string, number> = {};
    (siteTraffic?.history || []).forEach((day) => {
      Object.entries(day.pages || {}).forEach(([page, count]) => {
        map[page] = (map[page] || 0) + (Number(count) || 0);
      });
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [siteTraffic]);

  const totalVisits = Number(siteTraffic?.total_visits) || 0;
  const uniqueVisitors = Number(siteTraffic?.unique_visitors) || 0;
  const mobileVisits = Number(siteTraffic?.mobile_visits) || 0;
  const desktopVisits = Number(siteTraffic?.desktop_visits) || 0;
  const mobileShare = totalVisits > 0 ? Math.round((mobileVisits / totalVisits) * 100) : 0;
  const appVisits = aggregatedSources.find(([source]) => source === "android_app")?.[1] || 0;
  const webVisits = Math.max(0, totalVisits - appVisits);

  const hourlyData = React.useMemo(() => {
    const raw = siteTraffic?.hourly_distribution || {};
    const hours = Array.from({ length: 24 }, (_, hour) => {
      const hits =
        Number(raw[String(hour).padStart(2, "0")] ?? raw[String(hour)] ?? 0) || 0;
      const label =
        hour === 0 ? "12 AM" : hour < 12 ? `${hour} AM` : hour === 12 ? "12 PM" : `${hour - 12} PM`;
      return { hour, hits, label };
    });

    const totalHits = hours.reduce((sum, hour) => sum + hour.hits, 0);
    const maxHits = Math.max(1, ...hours.map((hour) => hour.hits));
    const peak = hours.reduce(
      (best, hour) => (hour.hits > best.hits ? hour : best),
      hours[0]
    );

    const sumHours = (start: number, end: number) =>
      hours
        .filter((hour) => hour.hour >= start && hour.hour < end)
        .reduce((sum, hour) => sum + hour.hits, 0);

    const morning = sumHours(5, 9);
    const day = sumHours(9, 17);
    const evening = sumHours(17, 21);
    const night = Math.max(0, totalHits - morning - day - evening);

    const slots = [
      { key: "morning", label: "Morning", window: "05:00–09:00", hits: morning, description: "Revision & formulas" },
      { key: "day", label: "Day", window: "09:00–17:00", hits: day, description: "Library & general study" },
      { key: "evening", label: "Evening", window: "17:00–21:00", hits: evening, description: "Mock tests & PYQs" },
      { key: "night", label: "Night", window: "21:00–05:00", hits: night, description: "Deep study & revision" },
    ].map((slot) => ({ ...slot, percent: safePercent(slot.hits, totalHits) }));

    let currentHourIST = 0;
    try {
      const now = new Date();
      const parsed = parseInt(
        now.toLocaleTimeString("en-US", {
          timeZone: "Asia/Kolkata",
          hour12: false,
          hour: "numeric",
        }),
        10
      );
      currentHourIST = Number.isFinite(parsed) ? parsed % 24 : 0;
    } catch {
      currentHourIST = 0;
    }

    let insight = "Not enough traffic data yet to identify a study window.";
    if (totalHits > 0) {
      if (peak.hour >= 17 && peak.hour < 21) {
        insight = `Peak time: ${peak.label} — schedule live tests and new PYQ sets in this window.`;
      } else if (peak.hour >= 21 || peak.hour < 5) {
        insight = `Peak time: ${peak.label} — late-evening tests reach the most students.`;
      } else if (peak.hour >= 5 && peak.hour < 9) {
        insight = `Peak time: ${peak.label} — best window for revision quizzes and daily practice.`;
      } else {
        insight = `Peak time: ${peak.label} — use this window for new test releases and announcements.`;
      }
    }

    return { hours, totalHits, maxHits, peak, slots, currentHourIST, insight };
  }, [siteTraffic]);

  const districtData = React.useMemo(() => {
    const raw = siteTraffic?.district_distribution || {};
    const aggregated = new Map<string, number>();

    Object.entries(raw).forEach(([name, count]) => {
      const label = districtLabel(name);
      aggregated.set(label, (aggregated.get(label) || 0) + (Number(count) || 0));
    });

    const entries = Array.from(aggregated.entries())
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1]);

    const total = entries.reduce((sum, [, count]) => sum + count, 0);
    const rankMap = new Map(entries.map(([name], index) => [name, index + 1]));
    const query = districtQuery.trim().toLowerCase();
    const filtered = query
      ? entries.filter(([name]) => name.toLowerCase().includes(query))
      : entries;
    const visible = query || showAllDistricts ? filtered : filtered.slice(0, 10);

    const hubs = ["Jaipur", "Sikar", "Kota", "Jodhpur"].map((label) => ({
      label,
      count: aggregated.get(label) || 0,
    }));

    return {
      entries,
      total,
      filtered,
      visible,
      rankMap,
      hubs,
      top: entries[0] || null,
    };
  }, [siteTraffic, districtQuery, showAllDistricts]);

  const examList = React.useMemo(
    () =>
      Object.entries(telemetry?.exam_breakdown || {})
        .map(([name, count]) => ({ name: name || "General", count: Number(count) || 0 }))
        .filter((entry) => entry.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
    [telemetry]
  );

  const examTotal = React.useMemo(
    () => examList.reduce((sum, entry) => sum + entry.count, 0) || 1,
    [examList]
  );

  const topSubjectList = React.useMemo(
    () =>
      Object.entries(telemetry?.subject_breakdown || {})
        .map(([subjectId, count]) => ({
          id: subjectId,
          name: subjectLabel(subjectId),
          count: Number(count) || 0,
        }))
        .filter((entry) => entry.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
    [telemetry, subjectLabel]
  );

  const topSubjectTotal = React.useMemo(
    () => topSubjectList.reduce((sum, entry) => sum + entry.count, 0) || 1,
    [topSubjectList]
  );

  const subjectPerformance = React.useMemo(
    () =>
      (subjectAnalytics || [])
        .map((row) => ({ ...row, displayName: subjectLabel(row.subject) }))
        .sort((a, b) => (Number(b.total_attempts) || 0) - (Number(a.total_attempts) || 0)),
    [subjectAnalytics, subjectLabel]
  );

  const needsAttention = Number(telemetry?.total_reports || 0) > 0;

  const quickActions = [
    {
      label: "Review question reports",
      description: "Resolve student objections",
      icon: AlertCircle,
      section: "reports",
    },
    {
      label: "Manage question bank",
      description: "Search, edit and bulk import MCQs",
      icon: Database,
      section: "questions",
    },
    {
      label: "Student directory",
      description: "Profiles, activity and access",
      icon: Users,
      section: "students",
    },
    {
      label: "Test manager",
      description: "Mock tests, PYQ sets and live tests",
      icon: Trophy,
      section: "tests",
    },
  ];

  return (
    <div className="space-y-4 pb-16">
      {/* Header + tab switcher */}
      <div className="rounded-[20px] border border-slate-200 bg-white p-4 dark:border-ink-600 dark:bg-ink-800">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-disha-purple/10 text-disha-purple dark:bg-disha-purple/25 dark:text-disha-purple-light">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black tracking-tight text-slate-900 dark:text-white sm:text-lg">
                Analytics
              </h2>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Student pulse, traffic, learning quality and growth in one place.
              </p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {lastUpdated
                  ? `Updated ${lastUpdated.toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}`
                  : "Live data"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={telemetryLoading || trafficLoading || subjectsLoading}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition-colors hover:border-disha-purple/50 disabled:opacity-50 dark:border-ink-600 dark:bg-ink-900 dark:text-slate-200"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                telemetryLoading || trafficLoading || subjectsLoading
                  ? "animate-spin text-disha-purple"
                  : ""
              }`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-100/80 p-1 dark:bg-ink-900">
          {ANALYTICS_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-bold transition-ui sm:flex-row sm:text-xs ${
                  isActive
                    ? "bg-disha-purple text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUMMARY */}
      {activeTab === "summary" && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {telemetryError && (
            <AnalyticsErrorBanner
              message={telemetryError}
              onRetry={() => void fetchTelemetry()}
            />
          )}
          {telemetryStale && (
            <AnalyticsErrorBanner
              tone="amber"
              message="Showing cached summary data. Tap Refresh to retry the live connection."
              onRetry={handleRefresh}
            />
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <AnalyticsKpiCard
              label="Registered Students"
              numericValue={telemetryLoading && !telemetry ? null : Number(telemetry?.total_students) || 0}
              value={telemetryLoading && !telemetry ? "—" : formatCount(telemetry?.total_students)}
              hint="Student profiles"
              icon={Users}
              tone="purple"
            />
            <AnalyticsKpiCard
              label="Active (24h)"
              numericValue={telemetryLoading && !telemetry ? null : Number(telemetry?.active_24h) || 0}
              value={telemetryLoading && !telemetry ? "—" : formatCount(telemetry?.active_24h)}
              hint="Opened the app in the last 24 hours"
              icon={Activity}
              tone="emerald"
            />
            <AnalyticsKpiCard
              label="Attempts Today"
              numericValue={telemetryLoading && !telemetry ? null : Number(telemetry?.today_attempts) || 0}
              value={telemetryLoading && !telemetry ? "—" : formatCount(telemetry?.today_attempts)}
              hint={`${safePercent(
                Number(telemetry?.today_attempts) || 0,
                Number(telemetry?.total_attempts) || 0
              )}% of all attempts`}
              icon={Target}
              tone="amber"
            />
            <AnalyticsKpiCard
              label="Total Attempts"
              numericValue={telemetryLoading && !telemetry ? null : Number(telemetry?.total_attempts) || 0}
              value={telemetryLoading && !telemetry ? "—" : formatCount(telemetry?.total_attempts)}
              hint="Practice and test submissions"
              icon={TrendingUp}
              tone="blue"
            />
            <AnalyticsKpiCard
              label="Question Bank"
              numericValue={telemetryLoading && !telemetry ? null : Number(telemetry?.total_questions) || 0}
              value={
                telemetryLoading && !telemetry ? "—" : formatCount(telemetry?.total_questions)
              }
              hint={`${formatCount(telemetry?.total_subjects)} subjects · ${formatCount(
                telemetry?.total_chapters
              )} chapters`}
              icon={Database}
              tone="purple"
            />
            <AnalyticsKpiCard
              label="Pending Reports"
              numericValue={telemetryLoading && !telemetry ? null : Number(telemetry?.total_reports) || 0}
              value={telemetryLoading && !telemetry ? "—" : formatCount(telemetry?.total_reports)}
              hint="Student objections awaiting review"
              icon={AlertCircle}
              tone={needsAttention ? "rose" : "emerald"}
              onClick={() => onNavigateSection?.("reports")}
            />
          </div>

          <AnalyticsCard
            icon={AlertCircle}
            title="Needs attention"
            subtitle="Items that need an admin decision"
          >
            {needsAttention ? (
              <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/20 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div>
                    <p className="text-xs font-black text-amber-900 dark:text-amber-200">
                      {formatCount(telemetry?.total_reports)} question reports are waiting for review
                    </p>
                    <p className="text-[11px] font-medium text-amber-800/80 dark:text-amber-300/80">
                      Resolve student objections to keep the question bank trustworthy.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection?.("reports")}
                  className="flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 text-[11px] font-black text-white transition-colors hover:bg-amber-700"
                >
                  Review reports
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <p className="text-xs font-bold">All caught up — no pending question reports.</p>
              </div>
            )}
          </AnalyticsCard>

          <AnalyticsCard
            icon={Zap}
            title="Quick actions"
            subtitle="Jump straight to the tools you use most"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.label}
                    type="button"
                    onClick={() => onNavigateSection?.(action.section)}
                    className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-left transition-ui hover:border-disha-purple/50 hover:bg-white active:scale-[0.99] dark:border-ink-600 dark:bg-ink-900 dark:hover:bg-ink-700"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-disha-purple/10 text-disha-purple dark:bg-disha-purple/25 dark:text-disha-purple-light">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-black text-slate-900 dark:text-white">
                        {action.label}
                      </p>
                      <p className="truncate text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {action.description}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-disha-purple" />
                  </button>
                );
              })}
            </div>
          </AnalyticsCard>
        </div>
      )}

      {/* AUDIENCE */}
      {activeTab === "audience" && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Website audience</h3>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Traffic, devices, districts and study timing.
              </p>
            </div>
            <AnalyticsRangePills
              value={range}
              options={RANGE_OPTIONS}
              onChange={(value) => setRange(value as RangeDays)}
            />
          </div>

          {trafficError && (
            <AnalyticsErrorBanner
              message={trafficError}
              onRetry={() => void fetchTraffic()}
            />
          )}
          {trafficStale && (
            <AnalyticsErrorBanner
              tone="amber"
              message="Showing cached traffic data. Tap Refresh to retry the live connection."
              onRetry={handleRefresh}
            />
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <AnalyticsKpiCard
              label="Page Views"
              value={trafficLoading && !siteTraffic ? "—" : formatCount(totalVisits)}
              hint={`${formatCount(appVisits)} app · ${formatCount(webVisits)} web`}
              icon={Eye}
              tone="blue"
            />
            <AnalyticsKpiCard
              label="Unique Visitors"
              value={trafficLoading && !siteTraffic ? "—" : formatCount(uniqueVisitors)}
              hint={`Last ${range} days`}
              icon={Users}
              tone="emerald"
            />
            <AnalyticsKpiCard
              label="Mobile Share"
              value={trafficLoading && !siteTraffic ? "—" : `${mobileShare}%`}
              hint={`${formatCount(mobileVisits)} mobile · ${formatCount(desktopVisits)} desktop`}
              icon={Smartphone}
              tone="amber"
            />
          </div>

          <AnalyticsCard
            icon={TrendingUp}
            title="Daily visits"
            subtitle={`Last ${range} days · ${
              range === 90 ? "weekly totals" : "daily totals"
            }`}
            action={
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-slate-500 dark:bg-ink-900 dark:text-slate-400">
                Peak {formatCount(maxDailyVisits)}
              </span>
            }
          >
            {trafficLoading && !siteTraffic ? (
              <ChartSkeleton bars={12} className="!border-0 !shadow-none !p-0 !rounded-none !bg-transparent" />
            ) : dailyTrend.length === 0 ? (
              <AnalyticsEmptyState
                icon={BarChart3}
                title="No traffic data for this period"
                hint="Visits will appear here once students open the app or website."
              />
            ) : (
              <div className="flex h-40 items-end gap-1 sm:gap-1.5">
                {dailyTrend.map((bucket, index) => {
                  const height = Math.max(4, Math.round((bucket.visits / maxDailyVisits) * 100));
                  const labelStep = Math.ceil(dailyTrend.length / 6);
                  const showLabel =
                    dailyTrend.length <= 7 || index === 0 || index % Math.max(1, labelStep) === 0;
                  return (
                    <div
                      key={bucket.key}
                      className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                      title={`${bucket.label}: ${bucket.visits} visits`}
                    >
                      <span className="text-[8px] font-black text-disha-purple opacity-0 transition-opacity group-hover:opacity-100 dark:text-disha-purple-light">
                        {bucket.visits}
                      </span>
                      <div
                        style={{ height: `${height}%` }}
                        className="w-full max-w-[26px] rounded-t-lg bg-gradient-to-t from-disha-purple to-disha-purple-light transition-ui duration-500 group-hover:brightness-110"
                      />
                      <span
                        className={`h-3 truncate text-[8px] font-bold text-slate-400 ${
                          showLabel ? "opacity-100" : "opacity-0"
                        }`}
                      >
                        {bucket.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </AnalyticsCard>

          <AnalyticsCard
            icon={Clock}
            title="Peak study hours"
            subtitle="24-hour activity in IST — best window to schedule live tests"
          >
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
              {hourlyData.slots.map((slot) => (
                <div
                  key={slot.key}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-ink-600 dark:bg-ink-900"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-black text-slate-800 dark:text-slate-200">
                      {slot.label}
                    </p>
                    <span className="text-[10px] font-black tabular-nums text-disha-purple dark:text-disha-purple-light">
                      {slot.percent}%
                    </span>
                  </div>
                  <p className="text-[9px] font-bold text-slate-400">{slot.window}</p>
                  <AnalyticsProgressBar value={slot.percent} className="mt-2" />
                  <p className="mt-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    {formatCount(slot.hits)} visits · {slot.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5 flex h-28 items-end gap-1 border-b border-slate-100 pb-1 dark:border-ink-600 sm:gap-1.5">
              {hourlyData.hours.map((hour) => {
                const isPeak = hourlyData.totalHits > 0 && hour.hour === hourlyData.peak.hour;
                const isCurrent = hour.hour === hourlyData.currentHourIST;
                const height =
                  hourlyData.totalHits > 0
                    ? Math.max(6, Math.round((hour.hits / hourlyData.maxHits) * 100))
                    : 8;
                return (
                  <div
                    key={hour.hour}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                    title={`${hour.label}: ${hour.hits} visits`}
                  >
                    <div
                      style={{ height: `${height}%` }}
                      className={`w-full max-w-[20px] rounded-t-md transition-ui ${
                        isPeak
                          ? "bg-gradient-to-t from-amber-600 to-amber-400"
                          : isCurrent
                            ? "bg-gradient-to-t from-emerald-600 to-emerald-400"
                            : hour.hits > 0
                              ? "bg-gradient-to-t from-disha-purple to-disha-purple-light opacity-80 group-hover:opacity-100"
                              : "bg-slate-200 dark:bg-ink-700"
                      }`}
                    />
                    <span className="text-[7px] font-mono font-bold text-slate-400">
                      {hour.hour % 3 === 0 ? String(hour.hour).padStart(2, "0") : ""}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-gradient-to-t from-disha-purple to-disha-purple-light" />
                Normal
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-amber-500" />
                Peak
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-emerald-500" />
                Current hour ({hourlyData.currentHourIST}:00)
              </span>
              <span className="ml-auto font-mono text-slate-400">
                {formatCount(hourlyData.totalHits)} visits
              </span>
            </div>

            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <p className="text-[11px] font-semibold leading-relaxed text-amber-900 dark:text-amber-200">
                {hourlyData.insight}
              </p>
            </div>
          </AnalyticsCard>

          <AnalyticsCard
            icon={MapPin}
            title="Top districts"
            subtitle="Where your students are studying from"
            action={
              districtData.top ? (
                <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-black text-rose-600 dark:text-rose-400">
                  #{districtData.top[0]} · {formatCount(districtData.top[1])}
                </span>
              ) : null
            }
          >
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
              {districtData.hubs.map((hub) => {
                const percent = safePercent(hub.count, districtData.total);
                return (
                  <div
                    key={hub.label}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-ink-600 dark:bg-ink-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-black text-slate-800 dark:text-slate-200">
                        {hub.label}
                      </p>
                      <span className="text-[10px] font-mono font-bold text-slate-400">{percent}%</span>
                    </div>
                    <p className="mt-1 text-lg font-black tabular-nums text-slate-900 dark:text-white">
                      {formatCount(hub.count)}
                    </p>
                    <AnalyticsProgressBar value={percent} tone="rose" className="mt-1.5" />
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <label className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={districtQuery}
                  onChange={(event) => setDistrictQuery(event.target.value)}
                  placeholder="Search districts..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-disha-purple dark:border-ink-600 dark:bg-ink-900 dark:text-white"
                />
              </label>
              {!districtQuery && districtData.filtered.length > 10 ? (
                <button
                  type="button"
                  onClick={() => setShowAllDistricts((value) => !value)}
                  className="self-start rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wide text-slate-600 transition-colors hover:bg-slate-200 dark:bg-ink-700 dark:text-slate-300 dark:hover:bg-ink-600 sm:self-auto"
                >
                  {showAllDistricts
                    ? "Show top 10"
                    : `Show all ${districtData.filtered.length}`}
                </button>
              ) : null}
            </div>

            {districtData.visible.length === 0 ? (
              <AnalyticsEmptyState
                icon={MapPin}
                title={districtQuery ? `No districts match "${districtQuery}"` : "No district data yet"}
                hint={
                  districtQuery
                    ? "Try a different spelling or clear the search."
                    : "District-wise visits will appear once students start using the app."
                }
              />
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                {districtData.visible.map(([district, count]) => {
                  const percent = safePercent(count, districtData.total);
                  const rank = districtData.rankMap.get(district) || 0;
                  return (
                    <div
                      key={district}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-ink-600 dark:bg-ink-900"
                    >
                      <span className="w-6 shrink-0 text-center text-[10px] font-black text-slate-400">
                        #{rank}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-200">
                            {district}
                          </p>
                          <span className="shrink-0 text-[10px] font-mono font-bold text-slate-500">
                            {formatCount(count)} · {percent}%
                          </span>
                        </div>
                        <AnalyticsProgressBar value={percent} className="mt-1.5" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </AnalyticsCard>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <AnalyticsCard
              icon={Share2}
              title="Traffic sources"
              subtitle="Where visitors come from"
            >
              {aggregatedSources.length === 0 ? (
                <AnalyticsEmptyState
                  icon={Share2}
                  title="No source data yet"
                  hint="Referral sources will appear as visitors arrive."
                />
              ) : (
                <div className="space-y-3">
                  {aggregatedSources.map(([source, count]) => {
                    const percent = safePercent(count, totalSourcesCount);
                    return (
                      <div key={source} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-bold">
                          <span className="truncate text-slate-700 dark:text-slate-200">
                            {sourceLabel(source)}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-slate-500">
                            {formatCount(count)} · {percent}%
                          </span>
                        </div>
                        <AnalyticsProgressBar value={percent} tone={sourceTone(source)} />
                      </div>
                    );
                  })}
                </div>
              )}
            </AnalyticsCard>

            <AnalyticsCard
              icon={BookOpen}
              title="Top pages"
              subtitle="Most visited screens and pages"
            >
              {aggregatedPages.length === 0 ? (
                <AnalyticsEmptyState
                  icon={BookOpen}
                  title="No page data yet"
                  hint="Page-level visits will appear once students browse the app."
                />
              ) : (
                <div className="space-y-2">
                  {aggregatedPages.map(([page, hits]) => (
                    <div
                      key={page}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 px-2.5 py-2 dark:border-ink-600 dark:bg-ink-900"
                    >
                      <p className="truncate font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        {page === "/" ? "Home" : page}
                      </p>
                      <span className="shrink-0 font-mono text-[10px] font-bold text-slate-500">
                        {formatCount(hits)} hits
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </AnalyticsCard>
          </div>
        </div>
      )}

      {/* LEARNING */}
      {activeTab === "learning" && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Learning performance
              </h3>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Practice depth, exam mix and topic-level accuracy.
              </p>
            </div>
            <AnalyticsRangePills
              value={range}
              options={RANGE_OPTIONS}
              onChange={(value) => setRange(value as RangeDays)}
            />
          </div>

          {telemetryError && (
            <AnalyticsErrorBanner
              message={telemetryError}
              onRetry={() => void fetchTelemetry()}
            />
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <AnalyticsKpiCard
              label="Active (24h)"
              value={telemetryLoading && !telemetry ? "—" : formatCount(telemetry?.active_24h)}
              hint="Students who opened the app"
              icon={Users}
              tone="emerald"
            />
            <AnalyticsKpiCard
              label="Attempts Today"
              value={telemetryLoading && !telemetry ? "—" : formatCount(telemetry?.today_attempts)}
              hint="Practice questions answered"
              icon={Activity}
              tone="amber"
            />
            <AnalyticsKpiCard
              label="Question Bank"
              value={telemetryLoading && !telemetry ? "—" : formatCount(telemetry?.total_questions)}
              hint={`${formatCount(telemetry?.total_subjects)} subjects`}
              icon={Database}
              tone="purple"
            />
            <AnalyticsKpiCard
              label="Live Test Submissions"
              value={
                telemetryLoading && !telemetry ? "—" : formatCount(telemetry?.total_submissions)
              }
              hint={`${formatCount(telemetry?.total_tests)} tests published`}
              icon={Trophy}
              tone="blue"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <AnalyticsCard
              icon={Target}
              title="Target exams"
              subtitle="What students are preparing for"
            >
              {examList.length === 0 ? (
                <AnalyticsEmptyState
                  icon={Target}
                  title="No exam data yet"
                  hint="Target exam choices will appear as students complete their profiles."
                />
              ) : (
                <div className="space-y-3">
                  {examList.map((exam) => {
                    const percent = clampPercent((exam.count / examTotal) * 100);
                    return (
                      <div key={exam.name} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-bold">
                          <span className="truncate text-slate-700 dark:text-slate-200">
                            {exam.name}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-slate-500">
                            {formatCount(exam.count)} · {percent}%
                          </span>
                        </div>
                        <AnalyticsProgressBar value={percent} />
                      </div>
                    );
                  })}
                </div>
              )}
            </AnalyticsCard>

            <AnalyticsCard
              icon={Flame}
              title="Most practiced subjects"
              subtitle="Question volume by subject"
            >
              {topSubjectList.length === 0 ? (
                <AnalyticsEmptyState
                  icon={Flame}
                  title="No practice data yet"
                  hint="Subject-wise practice volume will appear once students start solving questions."
                />
              ) : (
                <div className="space-y-3">
                  {topSubjectList.map((subject) => {
                    const percent = clampPercent((subject.count / topSubjectTotal) * 100);
                    return (
                      <div key={subject.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-bold">
                          <span className="truncate text-slate-700 dark:text-slate-200">
                            {subject.name}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-slate-500">
                            {formatCount(subject.count)} attempts
                          </span>
                        </div>
                        <AnalyticsProgressBar value={percent} tone="emerald" />
                      </div>
                    );
                  })}
                </div>
              )}
            </AnalyticsCard>
          </div>

          <AnalyticsCard
            icon={GraduationCap}
            title="Subject performance"
            subtitle={`Average score and weak-question share · last ${range} days`}
          >
            {subjectsError && (
              <AnalyticsErrorBanner
                message={subjectsError}
                onRetry={() => void fetchSubjects()}
                tone="amber"
              />
            )}
            {subjectsLoading || (!subjectAnalytics && !subjectsError) ? (
              <ListRowSkeleton count={4} />
            ) : subjectPerformance.length === 0 ? (
              <AnalyticsEmptyState
                icon={GraduationCap}
                title="No subject performance recorded yet"
                hint="Attempts in this period will appear here with average score and weak percentage."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-ink-600/60">
                {subjectPerformance.map((row) => (
                  <div
                    key={row.subject}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-200">
                        {row.displayName}
                      </p>
                      <p className="text-[10px] font-semibold text-slate-400">
                        {formatCount(row.total_attempts)} attempts ·{" "}
                        {formatCount(row.unique_students)} students
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-black text-emerald-600 dark:text-emerald-400">
                        {Number(row.avg_score || 0).toFixed(1)}% avg
                      </span>
                      <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-black text-amber-600 dark:text-amber-400">
                        {Number(row.weak_pct || 0).toFixed(1)}% weak
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </AnalyticsCard>

          <div className="pt-1">
            <SubjectTopicAccuracyHeatmap onInspectTopic={onInspectTopic} />
          </div>
        </div>
      )}

      {/* GROWTH */}
      {activeTab === "growth" && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">Growth & retention</h3>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Registration funnel, feature adoption and the most active students.
              </p>
            </div>
            <AnalyticsRangePills
              value={range}
              options={RANGE_OPTIONS}
              onChange={(value) => setRange(value as RangeDays)}
            />
          </div>

          <AdminUserActivitySection days={range} refreshToken={refreshToken} />
        </div>
      )}
    </div>
  );
};

export default AdminAnalyticsDashboard;
