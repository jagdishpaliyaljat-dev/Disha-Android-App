import * as React from "react";
import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from "../../lib/supabase";
import { loadUserProfile } from "../../utils/userProfileStorage";
import { triggerAdminToast } from "../../utils/adminToast";
import { ListRowSkeleton } from "./AdminSkeletonLoaders";
import { AIApiConfig, AIProvider, AIKeyHealthStatus } from "../../types";
import { 
  Plus, 
  Key, 
  Sparkles, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  AlertTriangle,
  Trash2, 
  Activity, 
  ShieldCheck, 
  Cpu, 
  Zap,
  Bot,
  Power,
  SlidersHorizontal,
  Database,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Edit3,
  Clock,
  History,
  Layers,
  ChevronDown,
  ChevronUp,
  Globe,
  X
} from "lucide-react";
import { ApiSettingsModal } from "./ApiSettingsModal";
import { AdminCard } from "./AdminCard";

const PROVIDER_METADATA: Record<AIProvider, {
  name: string;
  badgeClass: string;
  icon: React.FC<{ className?: string }>;
  tagline: string;
}> = {
  cliproxy: {
    name: "AGY Pro Proxy (5-Account)",
    badgeClass: "bg-[#EAF2EF] text-[#093E30] border-[#C9DDD5]",
    icon: Zap,
    tagline: "5-Account Auto-Rotation · Zero Quota Errors",
  },
  gemini: {
    name: "Google Gemini",
    badgeClass: "bg-[#EAF2EF] text-[#0E5A46] border-[#C9DDD5]",
    icon: Sparkles,
    tagline: "Multimodal & Native SDK",
  },
  openai: {
    name: "OpenAI (ChatGPT)",
    badgeClass: "bg-[#EAF2EF] text-[#093E30] border-[#C9DDD5]",
    icon: Cpu,
    tagline: "GPT-4o & Mini Models",
  },
  claude: {
    name: "Anthropic Claude",
    badgeClass: "bg-[#FBF2E1] text-[#9E6312] border-[#E8D5B0]",
    icon: Bot,
    tagline: "Claude 3.7 & 3.5 Sonnet",
  },
  groq: {
    name: "Groq (LPU Speed)",
    badgeClass: "bg-[#FCEEEB] text-[#B8422B] border-[#EBC8C0]",
    icon: Zap,
    tagline: "300+ Tokens/sec Inference",
  },
  openrouter: {
    name: "OpenRouter",
    badgeClass: "bg-[#EAF2EF] text-[#0E5A46] border-[#0E5A46]/20",
    icon: Globe,
    tagline: "DeepSeek, Llama & Universal Gateway",
  },
};

export const AIApiManagementSection: React.FC = () => {
  const [configs, setConfigs] = React.useState<AIApiConfig[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [showModal, setShowModal] = React.useState(false);
  const [editingConfig, setEditingConfig] = React.useState<AIApiConfig | null>(null);
  const [testingKeyId, setTestingKeyId] = React.useState<string | null>(null);
  const [togglingKeyId, setTogglingKeyId] = React.useState<string | null>(null);
  const [resettingKeyId, setResettingKeyId] = React.useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [deletingKeyId, setDeletingKeyId] = React.useState<string | null>(null);
  const [toastMessage, setToastMessage] = React.useState<{ type: "success" | "error"; text: string } | null>(null);
  const [reordering, setReordering] = React.useState(false);
  const [filterProvider, setFilterProvider] = React.useState<string>("all");
  const [rotationPolicy, setRotationPolicy] = React.useState<"priority_failover" | "round_robin">("priority_failover");
  const [showFailoverLog, setShowFailoverLog] = React.useState(false);
  const [telemetry, setTelemetry] = React.useState<any>(null);
  const [testFeedback, setTestFeedback] = React.useState<{ 
    id: string; 
    success: boolean; 
    message: string; 
    latencyMs?: number;
  } | null>(null);

  const AI_GATEWAY_URL = `${SUPABASE_URL}/functions/v1/ai-gateway`;

  const getAdminHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "apikey": SUPABASE_ANON_KEY,
    };
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    } catch {}
    return headers;
  };

  const fetchTelemetry = async () => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(AI_GATEWAY_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "get_status" }),
      });
      if (res.ok) {
        const data = await res.json();
        setTelemetry(data);
        if (data.policy) {
          setRotationPolicy(data.policy);
        }
      }
    } catch (_) {}
  };

  const fetchConfigs = async () => {
    setLoading(true);
    try {
      const headers = await getAdminHeaders();
      let serverConfigs: AIApiConfig[] = [];
      let fetchedFromServer = false;
      try {
        const response = await fetch(AI_GATEWAY_URL, {
          method: "POST",
          headers,
          body: JSON.stringify({ action: "list_configs" }),
        });
        if (response.ok) {
          const data = await response.json();
          serverConfigs = Array.isArray(data) ? data : (Array.isArray(data?.configs) ? data.configs : []);
          fetchedFromServer = true;
        }
      } catch (err) {
        console.warn("[AIApiManagement] Server fetch configs notice:", err);
      }

      // Only fall back to local cache metadata if server could not be reached
      let mergedConfigs = [...serverConfigs];
      if (!fetchedFromServer) {
        try {
          const raw = localStorage.getItem("disha2020_ai_api_configs_v1") || localStorage.getItem("quizpro_ai_api_configs_v1") || "{}";
          const localMap = JSON.parse(raw);
          Object.values(localMap).forEach((d: any) => {
            if (!d || !d.id) return;
            const existingIdx = mergedConfigs.findIndex(c => c.id === d.id);
            if (existingIdx === -1) {
              mergedConfigs.push({
                id: d.id,
                name: d.name || "AI Key",
                provider: (d.provider as AIProvider) || "gemini",
                apiKey: "•••••••••••••",
                model: d.model || "gemini-2.5-flash",
                enabled: d.enabled ?? true,
                priority: d.priority || (mergedConfigs.length + 1),
                status: "available",
                isSystem: d.id === "system-gemini",
                createdAt: d.createdAt || d.updatedAt,
              });
            }
          });
        } catch (clientErr) {
          console.warn("[AIApiManagement] Client configs read notice:", clientErr);
        }
      }

      setConfigs(mergedConfigs);
    } catch (e) {
      console.error("Failed to fetch configs", e);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchConfigs();
    fetchTelemetry();

    // Periodic telemetry polling every 10s to keep countdowns and failover events live
    const interval = setInterval(() => {
      fetchTelemetry();
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  const handleSetPolicy = async (newPolicy: "priority_failover" | "round_robin") => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(AI_GATEWAY_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "set_policy", policy: newPolicy })
      });
      if (res.ok) {
        setRotationPolicy(newPolicy);
        fetchTelemetry();
      }
    } catch (e) {
      console.error("Failed to update policy", e);
    }
  };

  const handleTestConfig = async (config: AIApiConfig) => {
    setTestingKeyId(config.id);
    setTestFeedback(null);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      try {
        controller.abort(new Error("Verification timed out"));
      } catch {
        controller.abort();
      }
    }, 20000);
    try {
      const headers = await getAdminHeaders();
      const response = await fetch(AI_GATEWAY_URL, {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          action: "test_key",
          configId: config.id,
          provider: config.provider || "gemini",
          model: config.model
        })
      });
      clearTimeout(timer);
      const data = await response.json();
      if (response.ok && data.success) {
        setTestFeedback({
          id: config.id,
          success: true,
          message: data.message || `Operational! Model responded in ${data.latencyMs || 0}ms.`,
          latencyMs: data.latencyMs,
        });
        fetchConfigs();
        fetchTelemetry();
      } else {
        let msg = data.error || data.message || `Failed to validate key with ${config.provider || "AI Provider"}.`;
        if (msg.includes("aborted") || msg.includes("AbortError")) {
          msg = "Connection timed out. The AI provider took too long to respond. Please try again.";
        }
        setTestFeedback({
          id: config.id,
          success: false,
          message: msg,
        });
        fetchConfigs();
      }
    } catch (err: any) {
      let msg = err?.message || "Network test failed.";
      if (msg.includes("aborted") || msg.includes("AbortError")) {
        msg = "Connection timed out. The AI provider took too long to respond. Please try again.";
      }
      setTestFeedback({
        id: config.id,
        success: false,
        message: msg
      });
    } finally {
      clearTimeout(timer);
      setTestingKeyId(null);
    }
  };

  const handleResetStatus = async (config: AIApiConfig) => {
    setResettingKeyId(config.id);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(AI_GATEWAY_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "reset_config", id: config.id }),
      });
      if (res.ok) {
        await fetchConfigs();
        await fetchTelemetry();
        setTestFeedback({
          id: config.id,
          success: true,
          message: `Status restored to Available. Cooldown cleared.`,
        });
      } else {
        const err = await res.json();
        triggerAdminToast(err.error || "Failed to reset status", "error");
      }
    } catch (e: any) {
      triggerAdminToast(e.message || "Failed to reset status", "error");
    } finally {
      setResettingKeyId(null);
    }
  };

  const handleToggleEnable = async (config: AIApiConfig) => {
    if (config.id === "system-gemini") {
      triggerAdminToast("The default system environment key is always enabled as fallback.", "info");
      return;
    }
    setTogglingKeyId(config.id);
    const newStatus = !config.enabled;
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(AI_GATEWAY_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "toggle_config", id: config.id, enabled: newStatus })
      });
      if (res.ok) {
        setConfigs(prev => prev.map(c => c.id === config.id ? { ...c, enabled: newStatus, status: newStatus ? "available" : "disabled" } : c));
        fetchTelemetry();
      } else {
        const err = await res.json();
        triggerAdminToast(err.error || "Failed to update configuration status", "error");
      }
    } catch (e: any) {
      triggerAdminToast(e.message || "Failed to update status", "error");
    } finally {
      setTogglingKeyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (id === "system-gemini") {
      setToastMessage({ type: "error", text: "The default system environment key cannot be deleted." });
      setTimeout(() => setToastMessage(null), 3000);
      return;
    }
    setDeletingKeyId(id);
    setConfirmDeleteId(null);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(AI_GATEWAY_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "delete_config", id })
      });
      if (res.ok) {
        setConfigs(prev => prev.filter(c => c.id !== id));
        fetchTelemetry();
        setToastMessage({ type: "success", text: "API key removed from rotation pool successfully." });
      } else {
        const err = await res.json().catch(() => ({}));
        setToastMessage({ type: "error", text: err.error || "Failed to delete config." });
      }
    } catch (e: any) {
      setToastMessage({ type: "error", text: e?.message || "Failed to delete config." });
    } finally {
      setDeletingKeyId(null);
      setTimeout(() => setToastMessage(null), 3500);
    }
  };

  const movePriority = async (configId: string, direction: "up" | "down") => {
    if (reordering) return;
    const index = configs.findIndex((c) => c.id === configId);
    if (index === -1) return;
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= configs.length) return;

    setReordering(true);
    const previousConfigs = configs;
    const newOrder = [...configs];
    const [moved] = newOrder.splice(index, 1);
    newOrder.splice(targetIndex, 0, moved);

    // Reassign numeric priorities 1..N
    const priorities: Record<string, number> = {};
    const updatedConfigs = newOrder.map((cfg, idx) => {
      const prio = idx + 1;
      priorities[cfg.id] = prio;
      return { ...cfg, priority: prio };
    });

    setConfigs(updatedConfigs);

    try {
      const headers = await getAdminHeaders();
      const res = await fetch(AI_GATEWAY_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "reorder_configs", priorities })
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || `Reorder failed (HTTP ${res.status})`);
      }
      fetchTelemetry();
    } catch (err: any) {
      setConfigs(previousConfigs);
      setToastMessage({ type: "error", text: err?.message || "Failed to reorder priority." });
      setTimeout(() => setToastMessage(null), 3500);
      console.warn("Priority sync failed:", err);
    } finally {
      setReordering(false);
    }
  };

  const getStatusBadge = (status?: AIKeyHealthStatus, remainingSec?: number) => {
    const norm = String(status || "available").toLowerCase();
    switch (norm) {
      case "available":
      case "active":
        return {
          label: "Available • Ready",
          className: "bg-[#EAF2EF] text-[#0E5A46] border-[#C9DDD5]",
          dotColor: "bg-[#1F8A68]",
        };
      case "rate_limited":
        return {
          label: remainingSec && remainingSec > 0 
            ? `Rate Limited (429) • Cooldown ${remainingSec}s` 
            : "Rate Limited (429)",
          className: "bg-[#FBF2E1] text-[#9E6312] border-[#E8D5B0] animate-pulse",
          dotColor: "bg-[#9E6312]",
        };
      case "quota_exhausted":
      case "exhausted":
        return {
          label: "Quota Exhausted",
          className: "bg-[#FCEEEB] text-[#B8422B] border-[#EBC8C0]",
          dotColor: "bg-[#B8422B]",
        };
      case "temporarily_unavailable":
        return {
          label: "Temporary Outage / 5xx",
          className: "bg-[#FBF2E1] text-[#9E6312] border-[#E8D5B0]",
          dotColor: "bg-[#9E6312]",
        };
      case "auth_failed":
      case "invalid":
        return {
          label: "Auth Failed • Invalid Key",
          className: "bg-[#FCEEEB] text-[#B8422B] border-[#EBC8C0]",
          dotColor: "bg-[#B8422B]",
        };
      case "disabled":
      default:
        return {
          label: "Disabled",
          className: "bg-[#7D7C76]/10 text-[#7D7C76] border-[#7D7C76]/20",
          dotColor: "bg-[#AAA8A1]",
        };
    }
  };

  const sortedConfigs = [...configs].sort((a, b) => (a.priority || 99) - (b.priority || 99));

  const filteredConfigs = filterProvider === "all" 
    ? sortedConfigs 
    : sortedConfigs.filter(c => (c.provider || "gemini") === filterProvider);

  return (
    <div className="space-y-6 sm:space-y-8 pb-16 animate-in fade-in slide-in-from-bottom-3 duration-700">
      {/* Toast Feedback Banner */}
      {toastMessage && (
        <div className={`p-4 rounded-[20px] border text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in ${
 toastMessage.type === "success"
 ? "bg-[#EAF2EF] border-[#C9DDD5] text-[#093E30]"
 : "bg-[#FCEEEB] border-[#EBC8C0] text-[#B8422B]"
 }`}>
          <div className="flex items-center gap-2">
            {toastMessage.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-[#0E5A46] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#B8422B] shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
          <button onClick={() => setToastMessage(null)} className="text-[10px] underline opacity-75 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* 1. Minimalist Header */}
      <div className="bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-black text-[#111110] tracking-tight">
              AI Rotation Pool
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-[#F1EFEA] text-[#4A4A46] text-[10px] font-black">
              {configs.length} Keys
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#EAF2EF] text-[#0E5A46] text-[10px] font-black">
              {configs.filter(c => c.enabled && (c.status === "available" || !c.status)).length} Healthy
            </span>
          </div>
          <p className="text-xs text-[#7D7C76] truncate">
            Automated failover &amp; key rotation across AI providers
          </p>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
          <button
            type="button"
            onClick={async () => {
              await Promise.all([fetchConfigs(), fetchTelemetry()]);
              setToastMessage({ type: "success", text: "AI Pool synchronized." });
              setTimeout(() => setToastMessage(null), 3000);
            }}
            disabled={loading}
            className="h-9 px-3 bg-[#F1EFEA] border-[0.75px] border-[#E8E5DF] text-[#4A4A46] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0E5A46]" : ""}`} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingConfig(null);
              setShowModal(true);
            }}
            className="h-9 px-3.5 bg-[#111110] hover:bg-[#111110] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-ui active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Key</span>
          </button>
        </div>
      </div>

      {/* Rotation Policy Selector */}
      <div className="bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center shrink-0">
            <Layers className="w-4.5 h-4.5" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-[#111110]">Routing Policy</h4>
            <p className="text-[11px] text-[#7D7C76]">
              {rotationPolicy === "priority_failover" ? "Priority-based sequential routing" : "Even distribution across pool"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex p-1 bg-[#F1EFEA] rounded-xl border-[0.75px] border-[#E8E5DF]">
          {[
            { id: "priority_failover", label: "Failover" },
            { id: "round_robin", label: "Round Robin" }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => handleSetPolicy(tab.id as any)}
              className={`px-4 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-ui ${
 rotationPolicy === tab.id
 ? "bg-white text-[#0E5A46]"
 : "text-[#7D7C76] hover:text-[#4A4A46]"
 }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* System Status Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Keys in Pool", value: configs.length, icon: Key, color: "text-disha-purple", bg: "bg-disha-purple/10" },
          { label: "Healthy", value: configs.filter(c => c.enabled && (c.status === "available" || !c.status)).length, icon: CheckCircle2, color: "text-[#0E5A46]", bg: "bg-[#EAF2EF]" },
          { label: "Cooldown", value: configs.filter(c => c.status === "rate_limited" || c.status === "temporarily_unavailable" || c.status === "quota_exhausted").length, icon: Clock, color: "text-[#9E6312]", bg: "bg-[#FBF2E1]" },
          { label: "Pool Uptime", value: `${configs.length > 0 ? Math.round((configs.filter(c => c.enabled && (c.status === "available" || !c.status)).length / configs.length) * 100) : 0}%`, icon: Activity, color: "text-disha-purple", bg: "bg-disha-purple/10" },
        ].map((card, i) => (
          <div key={i} className="bg-white rounded-xl border-[0.75px] border-[#E8E5DF] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-[#AAA8A1] uppercase tracking-widest">{card.label}</span>
              <div className={`w-7 h-7 rounded-lg ${card.bg} ${card.color} flex items-center justify-center`}>
                <card.icon className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl font-bold text-[#111110] tabular-nums font-mono">
              {card.value}
            </div>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-bold text-[#AAA8A1] uppercase tracking-widest mr-2 flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Filter:
        </span>
        {[
          { id: "all", label: "All", count: configs.length },
          { id: "cliproxy", label: "CLIProxy", count: configs.filter(c => c.provider === "cliproxy").length },
          { id: "gemini", label: "Gemini", count: configs.filter(c => (c.provider || "gemini") === "gemini").length },
          { id: "openai", label: "OpenAI", count: configs.filter(c => c.provider === "openai").length },
          { id: "claude", label: "Claude", count: configs.filter(c => c.provider === "claude").length },
          { id: "groq", label: "Groq", count: configs.filter(c => c.provider === "groq").length },
          { id: "openrouter", label: "OpenRouter", count: configs.filter(c => c.provider === "openrouter").length },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setFilterProvider(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-ui flex items-center gap-2 ${
 filterProvider === tab.id
 ? "bg-[#111110] text-white"
 : "bg-white border-[0.75px] border-[#E8E5DF] text-[#7D7C76] hover:bg-[#FAF9F7]"
 }`}
          >
            <span>{tab.label}</span>
            <span className={`px-1.5 rounded-full text-[9px] ${
 filterProvider === tab.id ? "bg-white/20 text-white" : "bg-[#F1EFEA] text-[#AAA8A1]"
 }`}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Configured API Keys List — Phase 3 Redesign */}
      <div className="bg-white border border-[#F1EFEA] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#FAF9F7] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Key className="w-4 h-4 text-[#AAA8A1]" />
            <h3 className="text-xs font-bold text-[#111110] uppercase tracking-tight">
              Active Rotation Pool
            </h3>
          </div>
          <span className="text-[10px] font-mono text-[#AAA8A1] tabular-nums">
            {filteredConfigs.length} NODE{filteredConfigs.length !== 1 ? 'S' : ''}
          </span>
        </div>

        {loading ? (
          <ListRowSkeleton count={5} />
        ) : filteredConfigs.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-xs text-[#AAA8A1]">No active keys found in this segment.</p>
            <button 
              onClick={() => { setEditingConfig(null); setShowModal(true); }} 
              className="mt-2 text-xs font-bold text-[#111110] hover:underline"
            >
              Initialize First Key
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#FAF9F7]">
            {filteredConfigs.map((config, index) => {
              const isTesting = testingKeyId === config.id;
              const isToggling = togglingKeyId === config.id;
              const isResetting = resettingKeyId === config.id;
              const feedback = testFeedback?.id === config.id ? testFeedback : null;
              const isSystem = config.id === "system-gemini" || (config as any).isSystem;
              const provider = (config.provider as AIProvider) || "gemini";
              const provMeta = PROVIDER_METADATA[provider] || PROVIDER_METADATA.gemini;
              const ProviderIcon = provMeta.icon;
              const cooldownSec =
                telemetry?.cooldowns?.[config.id] ??
                (config.cooldownUntil
                  ? Math.max(0, Math.ceil((new Date(config.cooldownUntil).getTime() - Date.now()) / 1000))
                  : config.remainingCooldownSec);
              const statusBadge = getStatusBadge(config.status, cooldownSec);
              const priorityNum = config.priority || (index + 1);

              return (
                <div key={config.id} className="group flex flex-col p-4 hover:bg-[#FAF9F7]/50 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      {/* Priority Selector (Mobile Friendly) */}
                      <div className="flex flex-col items-center gap-0.5 shrink-0 pt-1">
                        <button
                          type="button"
                          disabled={configs.findIndex((c) => c.id === config.id) <= 0 || reordering}
                          onClick={() => movePriority(config.id, "up")}
                          className="p-1 rounded-md text-[#E6E3DC] hover:text-[#111110] disabled:opacity-20 transition-colors"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <span className="text-[10px] font-bold font-mono text-[#111110] tabular-nums">
                          {priorityNum.toString().padStart(2, '0')}
                        </span>
                        <button
                          type="button"
                          disabled={configs.findIndex((c) => c.id === config.id) >= configs.length - 1 || reordering}
                          onClick={() => movePriority(config.id, "down")}
                          className="p-1 rounded-md text-[#E6E3DC] hover:text-[#111110] disabled:opacity-20 transition-colors"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>

                      {/* Icon & Details */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border border-[#F1EFEA] ${isSystem ? 'bg-[#111110] text-white' : 'bg-white text-[#4A4A46]'}`}>
                            {isSystem ? <ShieldCheck className="w-3.5 h-3.5" /> : <ProviderIcon className="w-3.5 h-3.5" />}
                          </div>
                          <h4 className="text-sm font-bold text-[#111110] truncate">
                            {config.name}
                          </h4>
                          {priorityNum === 1 && config.enabled && (
                            <div className="flex items-center gap-1 text-[10px] font-bold text-[#0E5A46] ml-1">
                              <Globe className="w-3 h-3" />
                              <span className="hidden sm:inline">PLATFORM PRIMARY</span>
                            </div>
                          )}
                        </div>

                        {/* Metadata - Zero Pill Discipline */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#7D7C76] font-medium">
                          <span className="text-[#111110]">{provMeta.name?.split(' ')[0]}</span>
                          <span className="text-[#E6E3DC]">/</span>
                          <span className="font-mono text-[10px]">{config.model?.slice(0, 15)}</span>
                          <span className="text-[#E6E3DC]">/</span>
                          <span className="flex items-center gap-1">
                            <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotColor}`} />
                            {statusBadge.label?.split('•')[0]}
                          </span>
                        </div>

                        {/* Stats - Tabular Nums */}
                        <div className="mt-2 flex items-center gap-4 text-[10px] font-bold text-[#AAA8A1] uppercase tracking-tighter">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[#E6E3DC]">Requests</span>
                            <span className="text-[#4A4A46] tabular-nums">{(config as any).requestCount ?? config.requestsTotal ?? 0}</span>
                          </div>
                          {config.errorsTotal ? (
                            <div className="flex items-center gap-1.5">
                              <span className="text-[#E6E3DC]">Errors</span>
                              <span className="text-[#B8422B] tabular-nums">{config.errorsTotal}</span>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Actions Menu */}
                    <div className="flex flex-wrap items-center gap-1 shrink-0 pt-1">
                      <button
                        onClick={() => handleTestConfig(config)}
                        disabled={isTesting}
                        className="p-2 text-[#AAA8A1] hover:text-[#0E5A46] hover:bg-[#EAF2EF] rounded-lg transition-colors disabled:opacity-50"
                        title="Test Node"
                      >
                        <Activity className={`w-4 h-4 ${isTesting ? "animate-spin" : ""}`} />
                      </button>

                      <button
                        onClick={() => { setEditingConfig(config); setShowModal(true); }}
                        className="p-2 text-[#AAA8A1] hover:text-[#111110] hover:bg-[#F1EFEA] rounded-lg transition-colors"
                        title="Edit Node"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      {!isSystem && (
                        <button
                          onClick={() => handleToggleEnable(config)}
                          disabled={isToggling}
                          className={`p-2 rounded-lg transition-colors ${
 config.enabled
 ? "text-[#0E5A46] hover:bg-[#EAF2EF]"
 : "text-[#E6E3DC] hover:text-[#7D7C76] hover:bg-[#F1EFEA]"
 }`}
                          title={config.enabled ? "Disable Node" : "Enable Node"}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                      )}

                      {!isSystem && (
                        confirmDeleteId === config.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(config.id)}
                              disabled={deletingKeyId === config.id}
                              className="px-2 py-1.5 bg-[#B8422B] text-white rounded-lg text-[10px] font-bold"
                            >
                              {deletingKeyId === config.id ? "..." : "CONFIRM"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="p-1.5 text-[#AAA8A1] hover:text-[#111110] transition-colors"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(config.id)}
                            className="p-2 text-[#E6E3DC] hover:text-[#B8422B] hover:bg-[#FCEEEB] rounded-lg transition-colors"
                            title="Remove Node"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {feedback && (
                    <div className={`mt-3 p-3 rounded-lg border text-[11px] font-medium flex items-center justify-between gap-3 ${
 feedback.success 
 ? "bg-[#EAF2EF] border-[#EAF2EF] text-[#093E30]"
 : "bg-[#FCEEEB] border-[#FCEEEB] text-[#B8422B]"
 }`}>
                      <div className="flex items-center gap-2 min-w-0">
                        {feedback.success ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                        <span className="truncate">{feedback.message}</span>
                      </div>
                      <button onClick={() => setTestFeedback(null)} className="text-[10px] font-bold uppercase tracking-widest opacity-50 hover:opacity-100">Dismiss</button>
                    </div>
                  )}

                  {(config.status === "rate_limited" || config.status === "temporarily_unavailable" || config.status === "quota_exhausted" || config.consecutiveErrors) && !feedback && (
                    <div className="mt-3 flex items-center justify-between p-3 rounded-lg bg-[#FBF2E1] border border-[#FBF2E1]">
                      <div className="flex items-center gap-2 text-[11px] font-bold text-[#9E6312]">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>NODE DEGRADED</span>
                      </div>
                      <button
                        onClick={() => handleResetStatus(config)}
                        disabled={isResetting}
                        className="px-3 py-1.5 bg-white border border-[#E8D5B0] text-[#9E6312] rounded-md text-[10px] font-bold uppercase tracking-tight hover:bg-[#FBF2E1] transition-colors"
                      >
                        {isResetting ? "Reinitializing..." : "Force Reset Node"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Key Modal */}
      {showModal && (
        <ApiSettingsModal 
          initialConfig={editingConfig}
          onClose={() => {
            setShowModal(false);
            setEditingConfig(null);
          }} 
          onSaved={() => {
            fetchConfigs();
            fetchTelemetry();
            setShowModal(false);
            setEditingConfig(null);
          }} 
        />
      )}
    </div>
  );
};

export default AIApiManagementSection;
