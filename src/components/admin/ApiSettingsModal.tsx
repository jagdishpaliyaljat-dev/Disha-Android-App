import * as React from "react";
import { loadUserProfile } from "../../utils/userProfileStorage";
import { triggerAdminToast } from "../../utils/adminToast";
import { AIApiConfig, AIProvider } from "../../types";
import { PROVIDER_RECOMMENDED_MODELS, AIModelDefinition, testAIKeyConnection } from "../../utils/aiProviderService";
import { 
  X, 
  Loader2, 
  Key, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles,
  Eye,
  EyeOff,
  Zap,
  Activity,
  Cpu,
  Bot,
  ExternalLink,
  Layers,
  Globe
} from "lucide-react";

interface ApiSettingsModalProps {
  onClose: () => void;
  onSaved: () => void;
  initialConfig?: AIApiConfig | null;
}

const PROVIDER_INFO: Record<AIProvider, {
  title: string;
  subtitle: string;
  keyPlaceholder: string;
  defaultName: string;
  docsUrl: string;
  docsLabel: string;
  badgeColor: string;
}> = {
  cliproxy: {
    title: "AGY Pro Proxy (5-Account Local)",
    subtitle: "5 Gmail Pro Accounts Auto-Rotation • Zero Quota Errors • OpenRouter Fallback",
    keyPlaceholder: "cliproxy-local",
    defaultName: "Antigravity Pro Proxy",
    docsUrl: "http://127.0.0.1:8317",
    docsLabel: "Proxy Status (port 8317)",
    badgeColor: "bg-[#EAF2EF] text-[#093E30] border-[#C9DDD5]",
  },
  gemini: {
    title: "Google Gemini",
    subtitle: "Native @google/genai SDK • Multimodal & High Speed Bilingual Reasoning",
    keyPlaceholder: "AIzaSy...",
    defaultName: "Google Gemini Key",
    docsUrl: "https://aistudio.google.com/app/apikey",
    docsLabel: "Get Gemini API Key",
    badgeColor: "bg-[#EAF2EF] text-[#0E5A46] border-[#C9DDD5]",
  },
  openai: {
    title: "OpenAI (ChatGPT)",
    subtitle: "GPT-4o, GPT-4o Mini & o3-mini • Industry Standard Precision",
    keyPlaceholder: "sk-proj-...",
    defaultName: "OpenAI ChatGPT Key",
    docsUrl: "https://platform.openai.com/api-keys",
    docsLabel: "Get OpenAI API Key",
    badgeColor: "bg-[#EAF2EF] text-[#093E30] border-[#C9DDD5]",
  },
  claude: {
    title: "Anthropic Claude",
    subtitle: "Claude 3.7 & 3.5 Sonnet / Haiku • Advanced Nuance & Comprehension",
    keyPlaceholder: "sk-ant-...",
    defaultName: "Anthropic Claude Key",
    docsUrl: "https://console.anthropic.com/settings/keys",
    docsLabel: "Get Anthropic Key",
    badgeColor: "bg-[#FBF2E1] text-[#9E6312] border-[#E8D5B0]",
  },
  groq: {
    title: "Groq (LPU Inference)",
    subtitle: "Llama 3.3 70B & Mixtral • Blazing Fast 300+ Tokens/Sec",
    keyPlaceholder: "gsk_...",
    defaultName: "Groq High-Speed Key",
    docsUrl: "https://console.groq.com/keys",
    docsLabel: "Get Groq API Key",
    badgeColor: "bg-[#FCEEEB] text-[#B8422B] border-[#EBC8C0]",
  },
  openrouter: {
    title: "OpenRouter (Universal Gateway)",
    subtitle: "DeepSeek R1, V3, Llama 3.3, Claude & GPT-4o • Single Unified API",
    keyPlaceholder: "sk-or-v1-...",
    defaultName: "OpenRouter Universal Key",
    docsUrl: "https://openrouter.ai/keys",
    docsLabel: "Get OpenRouter API Key",
    badgeColor: "bg-[#EAF2EF] text-[#0E5A46] border-[#0E5A46]/20",
  },
};

export const ApiSettingsModal: React.FC<ApiSettingsModalProps> = ({ onClose, onSaved, initialConfig }) => {
  const isEditing = Boolean(initialConfig?.id && initialConfig.id !== "system-gemini");
  const isSystem = initialConfig?.id === "system-gemini";

  const [selectedProvider, setSelectedProvider] = React.useState<AIProvider>(initialConfig?.provider || "gemini");
  const [newConfig, setNewConfig] = React.useState<Partial<AIApiConfig>>({ 
    provider: initialConfig?.provider || "gemini", 
    enabled: initialConfig?.enabled ?? true, 
    name: initialConfig?.name || PROVIDER_INFO.gemini.defaultName, 
    apiKey: initialConfig?.apiKey || "", 
    model: initialConfig?.model || PROVIDER_RECOMMENDED_MODELS[initialConfig?.provider || "gemini"]?.[0]?.id || "gemini-2.5-flash",
    priority: initialConfig?.priority ?? 1,
  });

  const [customModelName, setCustomModelName] = React.useState("");
  const [showApiKey, setShowApiKey] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [availableModels, setAvailableModels] = React.useState<AIModelDefinition[]>(
    PROVIDER_RECOMMENDED_MODELS[initialConfig?.provider || "gemini"] || PROVIDER_RECOMMENDED_MODELS.gemini
  );
  const [testResult, setTestResult] = React.useState<{ success: boolean; message: string; latencyMs?: number } | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  // When provider changes, update models list and default model
  const handleProviderChange = async (provider: AIProvider) => {
    setSelectedProvider(provider);
    const recommended = PROVIDER_RECOMMENDED_MODELS[provider] || [];
    setAvailableModels(recommended);
    
    const defaultModel = recommended[0]?.id || "";
    setNewConfig(prev => ({
      ...prev,
      provider,
      name: (!isEditing && prev.name === PROVIDER_INFO[selectedProvider]?.defaultName) 
        ? PROVIDER_INFO[provider].defaultName 
        : (prev.name || PROVIDER_INFO[provider].defaultName),
      model: defaultModel,
    }));
    setTestResult(null);

    // Fetch live models via secure ai-gateway admin action when supported
    // (all cloud providers; cliproxy is local-only and keeps recommended list)
    if (provider !== "cliproxy") {
      try {
        const headers = await getAdminHeaders();
        const gatewayUrl = await getAiGatewayUrl();
        const res = await fetch(gatewayUrl, {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: "list_provider_models",
            provider,
            ...(newConfig.apiKey && !newConfig.apiKey.includes("••••") ? { apiKey: newConfig.apiKey.trim() } : {}),
          }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (Array.isArray(data?.models) && data.models.length > 0) {
            setAvailableModels(data.models);
          }
        }
      } catch (err) {
        console.warn(`Failed to fetch models for ${provider}:`, err);
      }
    }
  };

  const getAdminHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    try {
      const { supabase, SUPABASE_ANON_KEY } = await import("../../lib/supabase");
      headers["apikey"] = SUPABASE_ANON_KEY;
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    } catch {}
    return headers;
  };

  const getAiGatewayUrl = async (): Promise<string> => {
    const { SUPABASE_URL } = await import("../../lib/supabase");
    return `${SUPABASE_URL}/functions/v1/ai-gateway`;
  };

  const selectedModelId = newConfig.model === "custom" 
    ? customModelName.trim() 
    : (newConfig.model || PROVIDER_RECOMMENDED_MODELS[selectedProvider]?.[0]?.id || "");

  const handleTest = async () => {
    const testKeyToUse = newConfig.apiKey?.trim();

    if (!testKeyToUse && !initialConfig?.id) {
      setTestResult({ success: false, message: "Please enter an API key to test." });
      return;
    }
    if (!selectedModelId) {
      setTestResult({ success: false, message: "Please select or enter a valid model." });
      return;
    }

    setTesting(true);
    setTestResult(null);
    try {
      const payload: any = {
        provider: selectedProvider,
        model: selectedModelId,
      };

      if (testKeyToUse && !testKeyToUse.includes("••••")) {
        payload.apiKey = testKeyToUse;
      } else if (initialConfig?.id) {
        payload.configId = initialConfig.id;
      }

      let testSuccess = false;
      let data: any = null;

      // 1. Attempt server-side verification first with a 20s AbortSignal timeout
      try {
        const controller = new AbortController();
        const serverTimer = setTimeout(() => {
          try {
            controller.abort(new Error("Verification timed out"));
          } catch {
            controller.abort();
          }
        }, 20000);
        try {
          const authHeaders = await getAdminHeaders();
          const gatewayUrl = await getAiGatewayUrl();
          const response = await fetch(gatewayUrl, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ action: "test_key", ...payload }),
            signal: controller.signal,
          });
          const respText = await response.text();
          try {
            data = JSON.parse(respText);
          } catch {
            data = { error: respText ? `Server response (${response.status}): ${respText.replace(/<[^>]*>?/gm, '').slice(0, 150)}` : `HTTP ${response.status}` };
          }
          if (response.ok && data.success) {
            testSuccess = true;
          }
        } finally {
          clearTimeout(serverTimer);
        }
      } catch (serverErr) {
        console.warn("Server-side test endpoint unavailable or timed out, using direct client verification:", serverErr);
      }

      // 2. Resilient client-side verification fallback if raw key is available
      if (!testSuccess && payload.apiKey && !payload.apiKey.includes("••••")) {
        try {
          const clientResult = await testAIKeyConnection({
            provider: selectedProvider,
            apiKey: payload.apiKey,
            model: selectedModelId,
          });
          if (clientResult.success) {
            testSuccess = true;
            data = clientResult;
          } else if (!data?.error) {
            data = clientResult;
          }
        } catch (clientErr: any) {
          if (!data?.error) {
            data = { error: clientErr?.message || "Client verification failed" };
          }
        }
      }

      if (testSuccess && data?.success) {
        setTestResult({ 
          success: true, 
          message: data.message || `Connected successfully! Latency: ${data.latencyMs || 0}ms.`,
          latencyMs: data.latencyMs,
        });
      } else {
        let displayError = data?.error || data?.message || `Failed to validate with ${PROVIDER_INFO[selectedProvider].title}.`;
        if (displayError.includes("aborted") || displayError.includes("AbortError")) {
          displayError = "Connection timed out. The AI provider took too long to respond. Please try again.";
        }
        setTestResult({ 
          success: false, 
          message: displayError
        });
      }
    } catch (e: any) {
      let rawMsg = e?.message || "";
      if (rawMsg.includes("aborted") || rawMsg.includes("AbortError")) {
        rawMsg = "Connection timed out. The AI provider took too long to respond. Please try again.";
      }
      setTestResult({ 
        success: false, 
        message: rawMsg || "Network error while connecting to server." 
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newConfig.name?.trim()) {
      triggerAdminToast("Please enter a name for this API configuration.", "error");
      return;
    }
    if (!isEditing && !newConfig.apiKey?.trim()) {
      triggerAdminToast("Please provide a valid API key.", "error");
      return;
    }
    if (!selectedModelId) {
      triggerAdminToast("Please specify a model ID.", "error");
      return;
    }

    setLoading(true);
    setSaveError(null);
    try {
      const headers = await getAdminHeaders();
      const payload: any = {
        name: newConfig.name.trim(),
        provider: selectedProvider,
        model: selectedModelId,
        enabled: newConfig.enabled ?? true,
        priority: typeof newConfig.priority === "number" ? newConfig.priority : 1,
      };

      if (newConfig.apiKey && !newConfig.apiKey.includes("••••") && newConfig.apiKey.trim().length > 0) {
        payload.apiKey = newConfig.apiKey.trim();
      }

      const configId = initialConfig?.id || ("config_" + Date.now());
      const gatewayUrl = await getAiGatewayUrl();
      const savePayload = {
        action: "save_config",
        id: configId,
        ...payload,
      };

      let serverSuccess = false;
      let serverErrorMsg = "";

      try {
        const response = await fetch(gatewayUrl, {
          method: "POST",
          headers,
          body: JSON.stringify(savePayload)
        });
        const respData = await response.json().catch(() => null);
        if (response.ok && respData?.success) {
          serverSuccess = true;
        } else {
          serverErrorMsg = respData?.error || `Server error (${response.status})`;
        }
      } catch (fetchErr: any) {
        serverErrorMsg = fetchErr?.message || "Network error saving API key";
      }

      if (!serverSuccess) {
        setSaveError(serverErrorMsg || "Could not save API key to server vault.");
        return;
      }

      // Persist non-secret metadata only for offline admin display
      try {
        const configDoc: any = {
          id: configId,
          name: newConfig.name.trim(),
          provider: selectedProvider,
          model: selectedModelId,
          enabled: newConfig.enabled ?? true,
          priority: typeof newConfig.priority === "number" ? newConfig.priority : 1,
          hasKey: Boolean(payload.apiKey || initialConfig?.apiKey),
          updatedAt: new Date().toISOString(),
        };
        const raw = localStorage.getItem("disha2020_ai_api_configs_v1") || localStorage.getItem("quizpro_ai_api_configs_v1") || "{}";
        const configs = JSON.parse(raw);
        configs[configId] = configDoc;
        localStorage.setItem("disha2020_ai_api_configs_v1", JSON.stringify(configs));
      } catch (err) {
        console.warn("[Admin ApiSettingsModal] Local config save notice:", err);
      }

      await onSaved();
      onClose();
    } catch (e: any) {
      console.error("[Admin ApiSettingsModal] Exception during save:", e);
      setSaveError(`Failed to save API key: ${e.message || "Unknown error"}`);
    } finally {
      setLoading(false);
    }
  };

  const currentProviderInfo = PROVIDER_INFO[selectedProvider];

  return (
    <div className="admin-studio fixed inset-0 z-[180] flex flex-col w-full h-[100dvh] bg-[#FAF9F7] overflow-hidden">
      <div className="bg-[#FAF9F7] w-full h-full flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="bg-[#FAF9F7]/95 md:backdrop-blur-xs border-b-[0.75px] border-[#E8E5DF] pt-[env(safe-area-inset-top,0px)] shrink-0">
          <div className="max-w-3xl mx-auto w-full px-[22px] sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Back"
                className="w-10 h-10 rounded-full bg-[#F1EFEA] hover:bg-[#E8E5DF] text-[#111110] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="w-9 h-9 rounded-[12px] bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="as-headline-sm text-[#111110] truncate">
                  {isEditing ? "Modify Node Configuration" : isSystem ? "System Configuration" : "Initialize New Node"}
                </h2>
                <p className="as-eyebrow text-[#7D7C76] mt-0.5 truncate">
                  Failover &amp; Rotation Strategy
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* Provider Selection (Minimal Grid) */}
          <div className="space-y-3">
            <label className="text-[10px] font-bold uppercase tracking-widest text-[#AAA8A1]">
              Inference Provider
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(["gemini", "openai", "claude", "groq", "openrouter"] as AIProvider[]).map((prov) => {
                const info = PROVIDER_INFO[prov];
                const isSelected = selectedProvider === prov;
                return (
                  <button
                    key={prov}
                    type="button"
                    disabled={isSystem}
                    onClick={() => handleProviderChange(prov)}
                    className={`px-4 py-3 rounded-xl border text-left transition-ui flex items-center gap-3 ${
 isSelected 
 ? "border-[#111110] bg-[#111110] text-white" 
 : "border-[#F1EFEA] bg-white text-[#4A4A46] hover:border-[#E6E3DC]"
 } ${isSystem ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                  >
                    <div className={isSelected ? "text-white" : "text-[#AAA8A1]"}>
                      {prov === "gemini" && <Sparkles className="w-4 h-4" />}
                      {prov === "openai" && <Cpu className="w-4 h-4" />}
                      {prov === "claude" && <Bot className="w-4 h-4" />}
                      {prov === "groq" && <Zap className="w-4 h-4" />}
                      {prov === "openrouter" && <Globe className="w-4 h-4" />}
                    </div>
                    <span className="text-xs font-bold truncate">{info.title.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* Config Name */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[#AAA8A1]">
                Registry Label
              </label>
              <input 
                type="text"
                required
                className="w-full px-4 py-2.5 rounded-xl border border-[#F1EFEA] bg-[#FAF9F7]/50 text-xs font-bold text-[#111110] focus:outline-none focus:border-[#111110] transition-colors" 
                placeholder={currentProviderInfo.defaultName} 
                value={newConfig.name} 
                onChange={e => setNewConfig({ ...newConfig, name: e.target.value })} 
              />
            </div>

            {/* Priority */}
            <div className="space-y-2">
              <label className="text-[10px] font-bold uppercase tracking-widest text-[#AAA8A1] flex items-center gap-1.5">
                <Layers className="w-3 h-3" />
                Sequence Rank
              </label>
              <input 
                type="number"
                min="1"
                max="99"
                required
                className="w-full px-4 py-2.5 rounded-xl border border-[#F1EFEA] bg-[#FAF9F7]/50 text-xs font-bold text-[#111110] focus:outline-none focus:border-[#111110] transition-colors tabular-nums" 
                value={newConfig.priority ?? 1} 
                onChange={e => setNewConfig({ ...newConfig, priority: parseInt(e.target.value) || 1 })} 
              />
            </div>
          </div>

          {/* Model selection */}
          <div className="space-y-2">
            <label className="text-[10px] font-bold uppercase tracking-widest text-[#AAA8A1]">
              Model Endpoint
            </label>
            <select
              className="w-full px-4 py-2.5 rounded-xl border border-[#F1EFEA] bg-[#FAF9F7]/50 text-xs font-bold text-[#111110] focus:outline-none focus:border-[#111110] transition-colors cursor-pointer appearance-none"
              value={newConfig.model}
              onChange={e => setNewConfig({ ...newConfig, model: e.target.value })}
            >
              {availableModels.map(m => (
                <option key={m.id} value={m.id}>
                  {m.displayName || m.name}
                </option>
              ))}
              <option value="custom">+ Manual Model Override</option>
            </select>

            {newConfig.model === "custom" && (
              <input
                type="text"
                placeholder="e.g. gemini-2.0-flash-exp"
                className="mt-2 w-full px-4 py-2.5 rounded-xl border border-[#111110] bg-white text-xs font-mono font-bold text-[#111110] focus:outline-none"
                value={customModelName}
                onChange={e => setCustomModelName(e.target.value)}
                required
              />
            )}
          </div>

          {/* API Key */}
          {!isSystem && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold uppercase tracking-widest text-[#AAA8A1]">
                  Authentication Secret
                </label>
                <a 
                  href={currentProviderInfo.docsUrl} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-[10px] font-bold text-[#111110] hover:underline flex items-center gap-1"
                >
                  Retrieve Key <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
              <div className="relative">
                <input 
                  type={showApiKey ? "text" : "password"}
                  required={!isEditing}
                  className="w-full px-4 py-2.5 pr-12 rounded-xl border border-[#F1EFEA] bg-[#FAF9F7]/50 text-xs font-mono font-bold text-[#111110] focus:outline-none focus:border-[#111110] transition-colors" 
                  placeholder={isEditing ? "••••••••••••••••" : currentProviderInfo.keyPlaceholder}
                  value={newConfig.apiKey || ""} 
                  onChange={e => {
                    setNewConfig({ ...newConfig, apiKey: e.target.value });
                    if (testResult) setTestResult(null);
                  }} 
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#AAA8A1] hover:text-[#111110] transition-colors"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[10px] text-[#AAA8A1] italic">
                Secret is encrypted at rest and never returned to the browser in plain text.
              </p>
            </div>
          )}

          {/* Toggle */}
          <div className="flex items-center justify-between p-4 rounded-xl border border-[#F1EFEA] bg-[#FAF9F7]/30">
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-[#111110]">Active Status</span>
              <p className="text-[10px] text-[#AAA8A1] font-medium">Allow system to include this node in rotation pools</p>
            </div>
            <button
              type="button"
              onClick={() => setNewConfig({ ...newConfig, enabled: !newConfig.enabled })}
              className={`w-10 h-6 rounded-full transition-colors relative ${newConfig.enabled ? 'bg-[#111110]' : 'bg-[#E8E5DF]'}`}
            >
              <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${newConfig.enabled ? 'left-5' : 'left-1'}`} />
            </button>
          </div>

          {/* Test/Save Feedback */}
          {(testResult || saveError) && (
            <div className={`p-4 rounded-xl border text-[11px] font-medium flex items-center justify-between gap-3 animate-in slide-in-from-top-2 ${
 (testResult?.success) 
 ? "bg-[#EAF2EF] border-[#EAF2EF] text-[#093E30]"
 : "bg-[#FCEEEB] border-[#FCEEEB] text-[#B8422B]"
 }`}>
              <div className="flex items-center gap-2 min-w-0">
                {(testResult?.success) ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                <span className="truncate">{testResult?.message || saveError}</span>
              </div>
              <button 
                type="button" 
                onClick={() => { setTestResult(null); setSaveError(null); }}
                className="text-[10px] font-bold uppercase tracking-widest opacity-50 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#FAF9F7] bg-[#FAF9F7]/30 flex items-center justify-between shrink-0">
          <button
            type="button"
            disabled={testing || (!newConfig.apiKey?.trim() && !initialConfig?.id)}
            onClick={handleTest}
            className="px-4 py-2 text-xs font-bold text-[#4A4A46] hover:text-[#111110] flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Activity className={`w-3.5 h-3.5 ${testing ? "animate-spin" : ""}`} />
            <span>{testing ? "Verifying..." : "Dry Run Test"}</span>
          </button>

          <div className="flex items-center gap-3">
            <button 
              type="button" 
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-[#AAA8A1] hover:text-[#111110] transition-colors"
            >
              Cancel
            </button>
            <button 
              type="submit" 
              onClick={handleSave}
              disabled={loading}
              className="px-6 py-2 bg-[#111110] text-white rounded-lg text-xs font-bold hover:bg-[#111110] transition-ui disabled:opacity-50 flex items-center gap-2"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isEditing ? "Update Registry" : "Commit Configuration"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

