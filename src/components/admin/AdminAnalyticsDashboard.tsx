import * as React from "react";
import {
  Users,
  Eye,
  UserCheck,
  TrendingUp,
  RefreshCw,
  BarChart3,
  Loader2,
  BookOpen,
  Trophy,
  Award,
  Zap,
  Target,
  Sparkles,
  Flame,
  AlertCircle,
  Database,
  Layers,
  CheckCircle2,
  Bell,
  Globe,
  Smartphone,
  ExternalLink,
  Download,
  Share2,
  Clock,
  Sun,
  Moon,
  Sunrise,
  Sunset,
  Lightbulb,
  MapPin,
  Search,
  Landmark
} from "lucide-react";
import { AdminCard } from "./AdminCard";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { subscribeToAdminLivePresence, LivePresenceSummary } from "../../utils/presenceService";
import { SubjectTopicAccuracyHeatmap } from "./SubjectTopicAccuracyHeatmap";
import { AdminUserActivitySection } from "./AdminUserActivitySection";
import { AdminLiveUserPulseStrip } from "./AdminLiveUserPulseStrip";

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

export interface AdminAnalyticsDashboardProps {
  initialSection?: "students" | "website" | "heatmap" | "activity";
  onInspectTopic?: (topicId: string, chapterId: string, subjectId: string) => void;
}

export const AdminAnalyticsDashboard: React.FC<AdminAnalyticsDashboardProps> = ({
  initialSection = "website",
  onInspectTopic,
}) => {
  const [activeSection, setActiveSection] = React.useState<"students" | "website" | "heatmap" | "activity">(initialSection);

  // Synchronize active tab whenever initialSection prop updates from parent navigation
  React.useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);
  const [telemetry, setTelemetry] = React.useState<CloudTelemetrySummary | null>(null);
  const [siteTraffic, setSiteTraffic] = React.useState<SiteTrafficSummary | null>(null);
  const [trafficDays, setTrafficDays] = React.useState<number>(7);
  const [loading, setLoading] = React.useState(true);
  const [lastRefreshed, setLastRefreshed] = React.useState<string | null>(null);
  const [districtSearchQuery, setDistrictSearchQuery] = React.useState("");

  const [livePresence, setLivePresence] = React.useState<LivePresenceSummary>({
    onlineCount: 1,
    mobileCount: 1,
    desktopCount: 0,
    pageBreakdown: { Home: 1 },
    activeUsers: [],
  });

  React.useEffect(() => {
    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeToAdminLivePresence((summary) => {
        setLivePresence(summary);
      });
    } catch (err) {
      console.warn("[AdminAnalytics] Presence subscribe note:", err);
    }
    return () => {
      try {
        unsubscribe();
      } catch {}
    };
  }, []);

  // Fetch student telemetry
  const fetchCloudTelemetry = React.useCallback(async () => {
    try {
      if (isSupabaseConfigured()) {
        const { data, error } = await supabase.rpc("get_admin_telemetry_summary");
        if (!error && data) {
          setTelemetry(data as CloudTelemetrySummary);
          try {
            localStorage.setItem("disha2020_cloud_telemetry_cache", JSON.stringify(data));
          } catch {}
          return;
        }
      }
    } catch (err) {
      console.warn("[AdminAnalytics] Error fetching cloud telemetry:", err);
    }

    try {
      const cached = localStorage.getItem("disha2020_cloud_telemetry_cache");
      if (cached) setTelemetry(JSON.parse(cached));
    } catch {}
  }, []);

  // Fetch website traffic
  const fetchSiteTraffic = React.useCallback(async () => {
    try {
      if (isSupabaseConfigured()) {
        const { data, error } = await supabase.rpc("get_site_traffic_summary", { p_days: trafficDays });
        if (!error && data) {
          setSiteTraffic(data as SiteTrafficSummary);
          try {
            localStorage.setItem("disha2020_site_traffic_cache", JSON.stringify(data));
          } catch {}
          return;
        }
      }
    } catch (err) {
      console.warn("[AdminAnalytics] Error fetching site traffic:", err);
    }

    try {
      const cached = localStorage.getItem("disha2020_site_traffic_cache");
      if (cached) setSiteTraffic(JSON.parse(cached));
    } catch {}
  }, [trafficDays]);

  const refreshAll = React.useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchCloudTelemetry(), fetchSiteTraffic()]);
    setLastRefreshed(new Date().toLocaleTimeString("hi-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    setLoading(false);
  }, [fetchCloudTelemetry, fetchSiteTraffic]);

  React.useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Aggregate sources from site traffic history
  const aggregatedSources = React.useMemo(() => {
    const map: Record<string, number> = {};
    if (siteTraffic?.history) {
      siteTraffic.history.forEach((day) => {
        if (day.sources) {
          Object.entries(day.sources).forEach(([src, count]) => {
            map[src] = (map[src] || 0) + Number(count);
          });
        }
      });
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [siteTraffic]);

  const totalSourcesCount = React.useMemo(() => {
    return aggregatedSources.reduce((acc, [, v]) => acc + v, 0) || 1;
  }, [aggregatedSources]);

  const platformSplit = React.useMemo(() => {
    const appVisits = aggregatedSources.find(([src]) => src === "android_app")?.[1] ?? 0;
    const total = siteTraffic?.total_visits ?? aggregatedSources.reduce((acc, [, v]) => acc + v, 0);
    const webVisits = Math.max(0, total - appVisits);
    return { appVisits, webVisits };
  }, [aggregatedSources, siteTraffic?.total_visits]);

  // Aggregate top pages from site traffic history
  const aggregatedPages = React.useMemo(() => {
    const map: Record<string, number> = {};
    if (siteTraffic?.history) {
      siteTraffic.history.forEach((day) => {
        if (day.pages) {
          Object.entries(day.pages).forEach(([pg, count]) => {
            map[pg] = (map[pg] || 0) + Number(count);
          });
        }
      });
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [siteTraffic]);

  const maxDailyVisits = React.useMemo(() => {
    if (!siteTraffic?.history || siteTraffic.history.length === 0) return 10;
    const max = Math.max(...siteTraffic.history.map((d) => Number(d.total_visits || 0)));
    return max > 0 ? max : 10;
  }, [siteTraffic]);

  // 24-hour peak study hours and activity distribution
  const hourlyActivity = React.useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, i) => {
      const hStr = String(i).padStart(2, "0");
      const hits = Number(
        siteTraffic?.hourly_distribution?.[hStr] ||
        siteTraffic?.hourly_distribution?.[String(i)] ||
        0
      );
      return {
        hour: i,
        hourLabel: `${String(i).padStart(2, "0")}:00`,
        displayLabel: i === 0 ? "12 AM" : i < 12 ? `${i} AM` : i === 12 ? "12 PM" : `${i - 12} PM`,
        hits,
      };
    });

    const maxHits = Math.max(...hours.map((h) => h.hits), 1);
    const totalHits = hours.reduce((acc, h) => acc + h.hits, 0);

    // Peak hour
    const sorted = [...hours].sort((a, b) => b.hits - a.hits);
    const peakSlot = sorted[0];
    const hasData = totalHits > 0;

    // Time Slot Aggregations (दिन के 4 मुख्य अध्ययन प्रहर)
    const morningHits = hours.filter((h) => h.hour >= 5 && h.hour < 9).reduce((acc, h) => acc + h.hits, 0);
    const dayHits = hours.filter((h) => h.hour >= 9 && h.hour < 17).reduce((acc, h) => acc + h.hits, 0);
    const eveningHits = hours.filter((h) => h.hour >= 17 && h.hour < 21).reduce((acc, h) => acc + h.hits, 0);
    const nightHits = hours.filter((h) => h.hour >= 21 || h.hour === 0).reduce((acc, h) => acc + h.hits, 0);

    // Current IST Hour
    const nowIST = new Date();
    let currentHourIST = 0;
    try {
      const istStr = nowIST.toLocaleTimeString("en-US", { timeZone: "Asia/Kolkata", hour12: false, hour: "numeric" });
      const parsed = parseInt(istStr, 10);
      currentHourIST = Number.isFinite(parsed) ? parsed % 24 : 0;
    } catch {
      currentHourIST = (nowIST.getUTCHours() + 5 + Math.floor((nowIST.getUTCMinutes() + 30) / 60)) % 24;
    }

    // Recommendation logic based on highest traffic slot
    let recommendation = "💡 डेटा टिप: जैसे-जैसे छात्र वेबसाइट और ऐप पर अभ्यास करेंगे, हर घंटे का लाइव ट्रैफिक इस हीटमैप में रियल-टाइम अपडेट होता रहेगा।";
    if (hasData) {
      if (eveningHits >= morningHits && eveningHits >= dayHits && eveningHits >= nightHits) {
        recommendation = "🔥 सर्वाधिक छात्र शाम 05:00 PM से 09:00 PM के बीच पढ़ाई करते हैं। लाइव टेस्ट आयोजित करने या नया टेस्ट ब्रॉडकास्ट भेजने का यह सबसे प्रभावशाली समय है।";
      } else if (nightHits >= morningHits && nightHits >= dayHits) {
        recommendation = "🌙 छात्र रात 09:00 PM से 12:00 AM (नाइट स्टडी) में सबसे ज्यादा टेस्ट हल करते हैं। इस समय नए PYQ सेट्स रिलीज करना अत्यधिक फलदायी होगा।";
      } else if (morningHits >= dayHits) {
        recommendation = "🌅 छात्र सुबह 05:00 AM से 09:00 AM (मॉर्निंग फोकस) में रिवीजन पसंद करते हैं। दैनिक करेंट अफेयर्स व फॉर्मूला टेस्ट सुबह जारी करना श्रेष्ठ रहेगा।";
      } else {
        recommendation = "☀️ छात्र दोपहर के समय 09:00 AM से 05:00 PM के बीच सक्रिय हैं। दोपहर में विशेष अभ्यास सत्र आयोजित किए जा सकते हैं।";
      }
    }

    return {
      hours,
      maxHits,
      totalHits,
      hasData,
      peakSlot,
      currentHourIST,
      recommendation,
      slots: [
        { label: "🌅 सुबह (05:00 - 09:00)", hits: morningHits, percent: totalHits ? Math.round((morningHits / totalHits) * 100) : 0, desc: "रिवीजन व फॉर्मूला अभ्यास" },
        { label: "☀️ दोपहर (09:00 - 17:00)", hits: dayHits, percent: totalHits ? Math.round((dayHits / totalHits) * 100) : 0, desc: "लाइब्रेरी व सामान्य अध्ययन" },
        { label: "🌇 शाम (17:00 - 21:00)", hits: eveningHits, percent: totalHits ? Math.round((eveningHits / totalHits) * 100) : 0, desc: "मॉक टेस्ट व PYQ प्रैक्टिस" },
        { label: "🌙 नाइट स्टडी (21:00 - 01:00)", hits: nightHits, percent: totalHits ? Math.round((nightHits / totalHits) * 100) : 0, desc: "गहन अध्ययन व टेस्ट रिवीजन" },
      ],
    };
  }, [siteTraffic]);

  // District-wise regional analytics calculations
  const districtAnalytics = React.useMemo(() => {
    const raw = siteTraffic?.district_distribution || {};
    const allEntries = Object.entries(raw).sort((a, b) => b[1] - a[1]);
    const totalHits = allEntries.reduce((acc, [, count]) => acc + count, 0);

    const filteredEntries = allEntries.filter(([name]) =>
      districtSearchQuery.trim()
        ? name.toLowerCase().includes(districtSearchQuery.trim().toLowerCase())
        : true
    );

    // Major Rajasthan coaching clusters for quick stats
    const sikarHits = raw["सीकर"] || 0;
    const jaipurHits = raw["जयपुर"] || 0;
    const kotaHits = raw["कोटा"] || 0;
    const jodhpurHits = raw["जोधपुर"] || 0;

    return {
      allEntries,
      filteredEntries,
      totalHits,
      sikarHits,
      jaipurHits,
      kotaHits,
      jodhpurHits,
      topDistrict: allEntries[0] ? allEntries[0][0] : "जयपुर",
      topCount: allEntries[0] ? allEntries[0][1] : 0,
    };
  }, [siteTraffic, districtSearchQuery]);

  // Student exam & subject lists
  const examList = React.useMemo(() => {
    if (!telemetry?.exam_breakdown) return [];
    return Object.entries(telemetry.exam_breakdown).sort((a, b) => b[1] - a[1]);
  }, [telemetry]);

  const totalExamStudents = React.useMemo(() => {
    return examList.reduce((acc, [, v]) => acc + v, 0) || 1;
  }, [examList]);

  const subjectList = React.useMemo(() => {
    if (!telemetry?.subject_breakdown) return [];
    return Object.entries(telemetry.subject_breakdown).sort((a, b) => b[1] - a[1]);
  }, [telemetry]);

  const totalSubjectAttempts = React.useMemo(() => {
    return subjectList.reduce((acc, [, v]) => acc + v, 0) || 1;
  }, [subjectList]);

  return (
    <div className="space-y-4 pb-16">
      {/* Real-time Live Student Pulse & Daily Velocity Strip */}
      <AdminLiveUserPulseStrip />

      {/* Minimalist Top Bar + Live Presence Strip */}
      <div className="bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E] p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
              Analytics
            </h2>
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {livePresence.onlineCount} Online
              </span>
              <span>·</span>
              <span className="tabular-nums">{livePresence.mobileCount} Mobile / {livePresence.desktopCount} PC</span>
            </div>
          </div>

          <button
            type="button"
            onClick={refreshAll}
            disabled={loading}
            className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            title="Refresh analytics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#7045D8]" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        {/* 4-Column Segmented Tab Bar (Mobile & Desktop Friendly) */}
        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100/80 dark:bg-[#130E26] rounded-xl">
          {[
            { id: "website" as const, label: "Traffic", icon: Globe },
            { id: "students" as const, label: "Students", icon: Users },
            { id: "heatmap" as const, label: "Heatmap", icon: Target },
            { id: "activity" as const, label: "Funnel", icon: TrendingUp },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#7045D8] text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────── */}
      {/* SECTION 1: WEBSITE VISITORS & TRAFFIC TELEMETRY */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeSection === "website" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          
          {/* Days Filter Strip */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase text-slate-600 dark:text-slate-400">समय सीमा:</span>
              <div className="flex items-center bg-white dark:bg-[#1F2330] p-1 rounded-xl border border-[rgba(112,69,216,0.18)] dark:border-[#31374A] shadow-xs">
                {[7, 14, 30].map((days) => (
                  <button
                    key={days}
                    onClick={() => setTrafficDays(days)}
                    className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer ${
                      trafficDays === days
                        ? "bg-[#7045D8] text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {days}D
                  </button>
                ))}
              </div>
            </div>

            <a
              href="https://analytics.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1.5"
            >
              <span>Google Analytics (GA4)</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* 4 Cards: Visits, Unique, Mobile %, App Downloads */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <AdminCard className="p-4 space-y-2 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">कुल पेज व्यूज</span>
                <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
                  <Eye className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                {loading ? "..." : (siteTraffic?.total_visits ?? 0).toLocaleString()}
              </div>
              <p className="text-[10px] font-bold text-slate-400">
                {platformSplit.appVisits.toLocaleString()} App • {platformSplit.webVisits.toLocaleString()} Webapp ({trafficDays}D)
              </p>
            </AdminCard>

            <AdminCard className="p-4 space-y-2 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">यूनिक विजिटर्स</span>
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {loading ? "..." : (siteTraffic?.unique_visitors ?? 0).toLocaleString()}
              </div>
              <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">नए छात्र एवं आगंतुक</p>
            </AdminCard>

            <AdminCard className="p-4 space-y-2 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">मोबाइल शेयर</span>
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                  <Smartphone className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                {loading
                  ? "..."
                  : siteTraffic?.total_visits && siteTraffic.total_visits > 0
                  ? Math.round(((siteTraffic.mobile_visits || 0) / siteTraffic.total_visits) * 100)
                  : 0}
                %
              </div>
              <p className="text-[10px] font-bold text-slate-400">
                {siteTraffic?.mobile_visits || 0} Mobile • {siteTraffic?.desktop_visits || 0} PC
              </p>
            </AdminCard>

            <AdminCard className="p-4 space-y-2 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">APK डाउनलोड सीटीए</span>
                <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
                  <Download className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-purple-600 dark:text-purple-400 tabular-nums">
                {loading ? "..." : (siteTraffic?.app_downloads ?? 0).toLocaleString()}
              </div>
              <p className="text-[10px] font-bold text-purple-600 dark:text-purple-400">वेबसाइट से डाउनलोड बटन टैप</p>
            </AdminCard>
          </div>

          {/* Daily Traffic Volume Bar Chart */}
          <AdminCard className="p-4 sm:p-6 space-y-4 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="space-y-0.5">
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#7045D8] dark:text-[#A78BFA]" />
                  <span>दैनिक विजिट ट्रेंड (Daily Visits Timeline)</span>
                </h3>
                <p className="text-[10px] text-slate-400 font-bold">प्रतिदिन वेबसाइट पर आने वाले छात्रों का वितरण</p>
              </div>
              <span className="text-[10px] font-mono font-black text-slate-400 uppercase">
                PEAK: {maxDailyVisits}
              </span>
            </div>

            {loading ? (
              <div className="h-40 flex items-center justify-center">
                <Loader2 className="w-6 h-6 text-[#7045D8] animate-spin" />
              </div>
            ) : !siteTraffic?.history || siteTraffic.history.length === 0 ? (
              <div className="h-40 flex items-center justify-center text-xs text-slate-400 font-bold">
                अभी तक कोई वेबसाइट विजिट दर्ज नहीं हुई है।
              </div>
            ) : (
              <div className="h-40 flex items-end justify-between gap-1 sm:gap-2 pt-4">
                {siteTraffic.history.map((item) => {
                  const visits = Number(item.total_visits || 0);
                  const heightPercent = Math.max(Math.round((visits / maxDailyVisits) * 100), 6);
                  return (
                    <div key={item.date} className="flex-1 flex flex-col items-center gap-1.5 group h-full justify-end">
                      <div className="text-[8px] font-bold text-[#7045D8] dark:text-[#A78BFA] opacity-0 group-hover:opacity-100 transition-opacity">
                        {visits}
                      </div>
                      <div
                        style={{ height: `${heightPercent}%` }}
                        className="w-full max-w-[28px] sm:max-w-[36px] rounded-t-xl bg-gradient-to-t from-[#7045D8] to-[#A78BFA] hover:brightness-110 transition-all shadow-xs"
                      />
                      <span className="text-[8px] font-black text-slate-400 uppercase hidden sm:block">
                        {(() => {
                          const parts = String(item.date || "").split("-").map(Number);
                          const d = parts.length === 3 && parts.every(Number.isFinite)
                            ? new Date(parts[0], parts[1] - 1, parts[2])
                            : new Date(item.date);
                          return Number.isFinite(d.getTime())
                            ? d.toLocaleDateString("hi-IN", { weekday: "short" })
                            : "—";
                        })()}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </AdminCard>

          {/* ────────────────────────────────────────────────────────── */}
          {/* PEAK STUDY HOURS & 24-HOUR ACTIVITY HEATMAP */}
          {/* ────────────────────────────────────────────────────────── */}
          <AdminCard className="p-4 sm:p-6 space-y-5 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
                      <span>पीक स्टडी आवर्स व 24-घंटे एक्टिविटी हीटमैप</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800/50">
                        IST Timezone
                      </span>
                    </h3>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                  दिन के किस प्रहर व समय छात्र सबसे ज्यादा वेबसाइट व ऐप पर पढ़ाई करते हैं (लाइव टेस्ट शेड्यूल करने का सर्वोत्तम समय)
                </p>
              </div>

              {/* Peak Hour Highlight Pill */}
              <div className="flex items-center gap-2.5 bg-[#F8F6FF] dark:bg-[#1C202F] p-2.5 px-3.5 rounded-2xl border border-[rgba(112,69,216,0.18)] dark:border-[#31374A] shadow-2xs self-start sm:self-auto">
                <Flame className="w-4 h-4 text-[#A78BFA] animate-pulse" />
                <div className="text-left">
                  <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">
                    सर्वाधिक सक्रिय समय
                  </span>
                  <span className="text-xs font-black text-slate-900 dark:text-white">
                    {hourlyActivity.hasData
                      ? `${hourlyActivity.peakSlot.displayLabel} (${hourlyActivity.peakSlot.hits} विजिट्स)`
                      : "रात 08:00 - 10:00 PM (अनुमानित)"}
                  </span>
                </div>
              </div>
            </div>

            {/* 4 Time Periods (अध्ययन प्रहर) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
              {hourlyActivity.slots.map((slot, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-2xl bg-[#FAF9FD] dark:bg-[#1F2330] border border-[rgba(112,69,216,0.18)] dark:border-[#31374A] space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-black text-slate-800 dark:text-slate-200">
                    <span className="truncate text-[11px]">{slot.label}</span>
                    <span className="text-orange-600 dark:text-orange-400 tabular-nums font-mono text-[11px]">
                      {slot.percent}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${slot.percent}%` }}
                      className="h-full bg-gradient-to-r from-amber-500 to-[#A78BFA] rounded-full transition-all duration-700"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold">
                    <span>{slot.hits} विजिट्स</span>
                    <span className="truncate max-w-[90px]">{slot.desc}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* 24-Hour Bar Histogram */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between text-[10px] font-black text-slate-400 uppercase tracking-wider px-1">
                <span>00:00 (12 AM)</span>
                <span>06:00 (6 AM)</span>
                <span>12:00 (12 PM)</span>
                <span>18:00 (6 PM)</span>
                <span>23:00 (11 PM)</span>
              </div>

              <div className="h-28 flex items-end justify-between gap-1 sm:gap-1.5 pt-2 border-b border-slate-100 dark:border-slate-800 pb-1">
                {hourlyActivity.hours.map((h) => {
                  const isCurrent = h.hour === hourlyActivity.currentHourIST;
                  const isPeak = hourlyActivity.hasData && h.hour === hourlyActivity.peakSlot.hour;
                  const heightPercent = hourlyActivity.hasData
                    ? Math.max(Math.round((h.hits / hourlyActivity.maxHits) * 100), 8)
                    : 12;

                  return (
                    <div
                      key={h.hour}
                      className="flex-1 flex flex-col items-center gap-1 group h-full justify-end relative cursor-pointer"
                      title={`${h.hourLabel} (${h.displayLabel}): ${h.hits} विजिट्स`}
                    >
                      {/* Tooltip on hover */}
                      <div className="absolute -top-7 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 text-white text-[9px] font-mono font-black py-0.5 px-1.5 rounded-md shadow-lg pointer-events-none whitespace-nowrap z-10">
                        {h.displayLabel}: {h.hits}
                      </div>

                      <div
                        style={{ height: `${heightPercent}%` }}
                        className={`w-full max-w-[18px] sm:max-w-[22px] rounded-t-lg transition-all shadow-2xs ${
                          isPeak
                            ? "bg-gradient-to-t from-red-600 via-orange-500 to-amber-400 animate-pulse shadow-orange-500/20"
                            : isCurrent
                            ? "bg-gradient-to-t from-emerald-600 to-teal-400"
                            : h.hits > 0
                            ? "bg-gradient-to-t from-[#7045D8] to-[#A78BFA] opacity-80 hover:opacity-100"
                            : "bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700"
                        }`}
                      />
                      <span
                        className={`text-[7px] sm:text-[8px] font-mono font-black uppercase ${
                          isCurrent
                            ? "text-emerald-600 dark:text-emerald-400 font-black"
                            : isPeak
                            ? "text-orange-600 dark:text-orange-400 font-black"
                            : "text-slate-400"
                        }`}
                      >
                        {h.hour % 3 === 0 ? String(h.hour).padStart(2, "0") : ""}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 px-1">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-gradient-to-t from-red-600 to-amber-400" />
                    <span>पीक घंटा</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                    <span>वर्तमान समय ({hourlyActivity.currentHourIST}:00)</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-gradient-to-t from-[#7045D8] to-[#A78BFA]" />
                    <span>सामान्य ट्रैफिक</span>
                  </span>
                </div>
                <span className="font-mono text-[9px] text-slate-400">
                  कुल दर्ज गतिविधियां: {hourlyActivity.totalHits.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Smart Actionable Admin Recommendation Box */}
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-300/60 dark:border-amber-800/50">
              <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-black text-amber-900 dark:text-amber-200">
                  स्मार्ट एडमिन सुझाव (Actionable Recommendation)
                </p>
                <p className="text-amber-800/90 dark:text-amber-300/90 font-bold leading-relaxed text-[11px]">
                  {hourlyActivity.recommendation}
                </p>
              </div>
            </div>
          </AdminCard>

          {/* ────────────────────────────────────────────────────────── */}
          {/* RAJASTHAN DISTRICT-WISE STUDENT & VISITOR ANALYTICS */}
          {/* ────────────────────────────────────────────────────────── */}
          <AdminCard className="p-4 sm:p-6 space-y-5 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-rose-500/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
                      <span>राजस्थान जिलावार छात्र व ट्रैफिक वितरण</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-[#7045D8] dark:text-rose-300 border border-rose-200 dark:border-rose-900/50">
                        District Footprint
                      </span>
                    </h3>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                  सीकर, जयपुर, कोटा, जोधपुर सहित राजस्थान के विभिन्न जिलों से आने वाले छात्रों का लाइव विश्लेषण
                </p>
              </div>

              {/* Top District Pill */}
              <div className="flex items-center gap-2.5 bg-[#F8F6FF] dark:bg-[#1C202F] p-2.5 px-3.5 rounded-2xl border border-[rgba(112,69,216,0.18)] dark:border-[#31374A] shadow-2xs self-start sm:self-auto">
                <Landmark className="w-4 h-4 text-[#7045D8] dark:text-[#A78BFA]" />
                <div className="text-left">
                  <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">
                    शीर्ष सक्रिय जिला
                  </span>
                  <span className="text-xs font-black text-slate-900 dark:text-white">
                    📍 {districtAnalytics.topDistrict} ({districtAnalytics.topCount} विजिट्स)
                  </span>
                </div>
              </div>
            </div>

            {/* 4 Major Rajasthan Coaching Hubs Quick Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              {[
                { name: "जयपुर (Jaipur)", count: districtAnalytics.jaipurHits, tag: "राजधानी व मुख्य केंद्र", bg: "bg-blue-500/10 text-blue-600" },
                { name: "सीकर (Sikar)", count: districtAnalytics.sikarHits, tag: "कोचिंग हब (REET/CET/NDA)", bg: "bg-rose-500/10 text-rose-600" },
                { name: "कोटा (Kota)", count: districtAnalytics.kotaHits, tag: "एजुकेशन सिटी (NEET/JEE)", bg: "bg-emerald-500/10 text-emerald-600" },
                { name: "जोधपुर (Jodhpur)", count: districtAnalytics.jodhpurHits, tag: "पश्चिमी संभाग केंद्र", bg: "bg-purple-500/10 text-purple-600" },
              ].map((hub) => {
                const total = districtAnalytics.totalHits || 1;
                const percent = Math.round((hub.count / total) * 100);
                return (
                  <div
                    key={hub.name}
                    className="p-3 rounded-2xl bg-[#FAF9FD] dark:bg-[#1F2330] border border-[rgba(112,69,216,0.18)] dark:border-[#31374A] space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-slate-800 dark:text-slate-200 truncate">{hub.name}</span>
                      <span className="text-[10px] font-bold text-slate-400 font-mono">{percent}%</span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-lg font-black text-slate-900 dark:text-white font-mono">{hub.count}</span>
                      <span className="text-[9px] font-bold text-slate-400">विजिट्स</span>
                    </div>
                    <p className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 truncate">{hub.tag}</p>
                  </div>
                );
              })}
            </div>

            {/* District Search & Distribution List */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <span className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  सभी सक्रिय जिले ({districtAnalytics.allEntries.length})
                </span>
                
                {/* Search Input */}
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={districtSearchQuery}
                    onChange={(e) => setDistrictSearchQuery(e.target.value)}
                    placeholder="जिला खोजें (उदा. सीकर, कोटा)..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-white dark:bg-[#171923] border border-[rgba(112,69,216,0.18)] dark:border-[#31374A] focus:outline-hidden focus:border-[#7045D8] text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {districtAnalytics.filteredEntries.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 font-bold">
                  {districtSearchQuery ? `"${districtSearchQuery}" नाम से कोई जिला नहीं मिला` : "अभी तक कोई जिलावार डेटा दर्ज नहीं हुआ है।"}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1 no-scrollbar">
                  {districtAnalytics.filteredEntries.map(([district, count], idx) => {
                    const total = districtAnalytics.totalHits || 1;
                    const percent = Math.round((count / total) * 100);
                    const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`;

                    return (
                      <div
                        key={district}
                        className="p-3 rounded-2xl bg-[#F8F6FF]/50 dark:bg-[#171923] border border-[rgba(112,69,216,0.18)] dark:border-[#31374A] flex items-center justify-between gap-3 group hover:border-[#7045D8] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span className="text-xs font-bold text-slate-400 font-mono shrink-0 w-6 text-center">
                            {medal}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between text-xs font-bold mb-1">
                              <span className="text-slate-900 dark:text-white truncate">
                                📍 {district}
                              </span>
                              <span className="text-slate-500 font-mono text-[11px] shrink-0">
                                {count} ({percent}%)
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                style={{ width: `${Math.max(percent, 4)}%` }}
                                className="h-full bg-gradient-to-r from-[#7045D8] to-[#A78BFA] rounded-full transition-all duration-700"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Actionable Regional Strategy Box */}
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-300/60 dark:border-rose-900/50">
              <Landmark className="w-4 h-4 text-[#7045D8] dark:text-[#A78BFA] shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-black text-rose-950 dark:text-rose-200">
                  रणनीतिक क्षेत्रीय सुझाव (Regional Strategy Insight)
                </p>
                <p className="text-rose-900/90 dark:text-rose-300/90 font-bold leading-relaxed text-[11px]">
                  {districtAnalytics.sikarHits + districtAnalytics.jaipurHits > 0
                    ? `📍 जयपुर व सीकर संभाग से कुल ${Math.round(((districtAnalytics.sikarHits + districtAnalytics.jaipurHits) / (districtAnalytics.totalHits || 1)) * 100)}% छात्र एक्टिव हैं! आगामी भर्ती परीक्षाओं (REET, 2nd Grade, CET) के लिए इन जिलों के टेलीग्राम स्टडी ग्रुप्स में लाइव टेस्ट की पूर्व-सूचना देने पर उच्चतम परिणाम मिलेंगे।`
                    : "💡 जैसे-जैसे राजस्थान के विभिन्न जिलों से छात्र टेस्ट हल करेंगे, जिलेवार सटीक सहभागिता इस डैशबोर्ड में रियल-टाइम अपडेट होती रहेगी।"}
                </p>
              </div>
            </div>
          </AdminCard>

          {/* Acquisition Channels & Top Pages Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            
            {/* Traffic Acquisition Channels */}
            <AdminCard className="p-4 sm:p-6 space-y-4 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-emerald-600" />
                  <span>ट्रैफिक स्रोत (Traffic Sources)</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-400 font-black uppercase">CHANNELS</span>
              </div>

              {aggregatedSources.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 font-bold">
                  कोई स्रोत डेटा उपलब्ध नहीं
                </div>
              ) : (
                <div className="space-y-3">
                  {aggregatedSources.map(([source, count]) => {
                    const percent = Math.round((count / totalSourcesCount) * 100);
                    const color = source.includes("telegram")
                      ? "bg-sky-500"
                      : source.includes("whatsapp")
                      ? "bg-emerald-500"
                      : source.includes("google")
                      ? "bg-[#7045D8]"
                      : source.includes("youtube")
                      ? "bg-rose-500"
                      : "bg-[#7045D8]";

                    return (
                      <div key={source} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="capitalize text-slate-800 dark:text-slate-200">{source}</span>
                          <span className="text-slate-500 font-mono text-[11px]">
                            {count} ({percent}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            style={{ width: `${percent}%` }}
                            className={`h-full ${color} rounded-full transition-all duration-700`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </AdminCard>

            {/* Top Visited Pages */}
            <AdminCard className="p-4 sm:p-6 space-y-4 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-purple-600" />
                  <span>सर्वाधिक देखे गए पेज (Top Pages)</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-400 font-black uppercase">PAGES</span>
              </div>

              {aggregatedPages.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 font-bold">
                  कोई पेज डेटा उपलब्ध नहीं
                </div>
              ) : (
                <div className="space-y-2.5">
                  {aggregatedPages.map(([page, hits]) => {
                    const totalVisits = siteTraffic?.total_visits || 1;
                    const percent = Math.round((hits / totalVisits) * 100);
                    return (
                      <div
                        key={page}
                        className="p-3 rounded-2xl bg-[#F8F6FF]/60 dark:bg-[#171923] border border-[rgba(112,69,216,0.18)] dark:border-[#31374A] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-slate-900 dark:text-white font-mono truncate">
                            {page}
                          </p>
                          <div className="w-full h-1 rounded-full bg-slate-200 dark:bg-slate-800 mt-1.5 overflow-hidden">
                            <div
                              style={{ width: `${percent}%` }}
                              className="h-full bg-purple-600 rounded-full"
                            />
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-black font-mono text-slate-900 dark:text-white">
                            {hits} Hits
                          </span>
                          <span className="block text-[9px] text-slate-400 font-bold">{percent}% Share</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </AdminCard>
          </div>

        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* SECTION 2: STUDENT PRACTICE & TEST TELEMETRY */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeSection === "students" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          
          {/* Key Metrics 4-Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <AdminCard className="p-4 space-y-2 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">सक्रिय अभ्यर्थी</span>
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Users className="w-4.5 h-4.5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                {loading ? "..." : (telemetry?.active_24h ?? 0)}
              </div>
              <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>पिछले 24 घंटों में एक्टिव</span>
              </p>
            </AdminCard>

            <AdminCard className="p-4 space-y-2 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">कुल प्रश्न बैंक</span>
                <div className="w-9 h-9 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center">
                  <Database className="w-4.5 h-4.5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                {loading ? "..." : (telemetry?.total_questions ?? 0).toLocaleString()}
              </div>
              <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                {telemetry?.total_subjects ?? 8} विषय • {telemetry?.total_chapters ?? 48} अध्याय
              </p>
            </AdminCard>

            <AdminCard className="p-4 space-y-2 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">लाइव टेस्ट सहभागिता</span>
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Trophy className="w-4.5 h-4.5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                {loading ? "..." : (telemetry?.total_submissions ?? 0).toLocaleString()}
              </div>
              <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                {telemetry?.total_tests ?? 0} टेस्ट आयोजित
              </p>
            </AdminCard>

            <AdminCard className="p-4 space-y-2 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">त्रुटि रिपोर्टें / टिकट</span>
                <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <AlertCircle className="w-4.5 h-4.5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                {loading ? "..." : (telemetry?.total_reports ?? 0)}
              </div>
              <p className="text-[10px] font-bold text-purple-600 dark:text-purple-400">
                लंबित समीक्षा अनुरोध
              </p>
            </AdminCard>
          </div>

          {/* Detailed Distribution Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            
            {/* Target Exams Breakdown */}
            <AdminCard className="p-4 sm:p-6 space-y-4 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#7045D8] dark:text-[#A78BFA]" />
                  <span>अभ्यर्थियों के लक्षित परीक्षा वर्ग (Target Exams)</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-400 font-bold uppercase">
                  {examList.length} श्रेणियां
                </span>
              </div>

              {loading ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-6 h-6 text-[#7045D8] animate-spin" />
                </div>
              ) : examList.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 font-bold">
                  कोई परीक्षा डेटा उपलब्ध नहीं
                </div>
              ) : (
                <div className="space-y-3">
                  {examList.map(([examName, count]) => {
                    const percent = Math.round((count / totalExamStudents) * 100);
                    return (
                      <div key={examName} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-slate-800 dark:text-slate-200">{examName}</span>
                          <span className="text-slate-500 font-mono text-[11px]">
                            {count} छात्र ({percent}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            style={{ width: `${percent}%` }}
                            className="h-full bg-gradient-to-r from-[#7045D8] to-[#A78BFA] rounded-full transition-all duration-700"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </AdminCard>

            {/* Most Practiced Subjects */}
            <AdminCard className="p-4 sm:p-6 space-y-4 border-[rgba(112,69,216,0.18)] dark:border-[#31374A]">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-500" />
                  <span>सर्वाधिक अभ्यास किए गए विषय (Top Subjects)</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-400 font-bold uppercase">
                  हल आवृत्ति
                </span>
              </div>

              {loading ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-6 h-6 text-[#7045D8] animate-spin" />
                </div>
              ) : subjectList.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 font-bold">
                  अभ्यास डेटा रिकॉर्ड हो रहा है
                </div>
              ) : (
                <div className="space-y-3">
                  {subjectList.map(([subj, count]) => {
                    const percent = Math.round((count / totalSubjectAttempts) * 100);
                    return (
                      <div key={subj} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-slate-800 dark:text-slate-200 truncate max-w-[200px]">{subj}</span>
                          <span className="text-slate-500 font-mono text-[11px]">
                            {count} हल ({percent}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            style={{ width: `${percent}%` }}
                            className="h-full bg-gradient-to-r from-emerald-500 to-teal-600 rounded-full transition-all duration-700"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </AdminCard>
          </div>

        </div>
      )}

      {activeSection === "heatmap" && (
        <SubjectTopicAccuracyHeatmap onInspectTopic={onInspectTopic} />
      )}

      {activeSection === "activity" && (
        <AdminUserActivitySection />
      )}

    </div>
  );
};
