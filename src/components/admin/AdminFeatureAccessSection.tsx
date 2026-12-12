import React, { useState, useEffect } from "react";
import {
  Shield,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCw,
  Save,
  Search,
  UserCheck,
  UserX,
  Calendar,
  Clock,
  Sparkles,
  Sliders,
  DollarSign,
  Plus,
} from "lucide-react";
import {
  FeatureAccessRule,
  fetchFeatureRulesFromCloud,
  saveFeatureRuleToCloud,
  DEFAULT_FEATURE_RULES,
} from "../../services/payment/featureAccessService";
import {
  AdminPremiumPlan,
  getLocalPremiumPlans,
  savePremiumPlansToCloud,
} from "../../services/payment/premiumConfigService";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { triggerHaptic, playClickSound } from "../../utils/audioFeedback";
import { showAppToast } from "../../utils/adminToast";
import { buildIlikeOrFilter } from "../../utils/postgrestFilter";

interface AdminFeatureAccessSectionProps {
  adminEmail?: string;
}

interface UserSearchResult {
  id: string;
  email: string;
  displayName: string;
  isPremium: boolean;
  premiumPlan: string | null;
  premiumUntil: string | null;
  vipExpiry: string | null;
}

export const AdminFeatureAccessSection: React.FC<AdminFeatureAccessSectionProps> = ({
  adminEmail = "admin",
}) => {
  const [rules, setRules] = useState<Record<string, FeatureAccessRule>>({ ...DEFAULT_FEATURE_RULES });
  const [plans, setPlans] = useState<AdminPremiumPlan[]>(() => getLocalPremiumPlans());
  const [renewalWindowDays, setRenewalWindowDays] = useState<number>(7);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // User search & manual override state
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [selectedUser, setSelectedUser] = useState<UserSearchResult | null>(null);
  const [grantPlanId, setGrantPlanId] = useState("monthly");
  const [grantDays, setGrantDays] = useState(30);
  const [grantNotes, setGrantNotes] = useState("Admin manual grant");
  const [isGranting, setIsGranting] = useState(false);

  // Load cloud rules and settings
  useEffect(() => {
    let mounted = true;
    async function loadData() {
      setIsLoading(true);
      try {
        const cloudRules = await fetchFeatureRulesFromCloud();
        if (mounted && cloudRules) setRules(cloudRules);

        if (isSupabaseConfigured()) {
          const { data: setRow } = await supabase
            .from("app_settings")
            .select("value")
            .eq("key", "subscription_renewal_window_days")
            .maybeSingle();

          if (mounted && setRow?.value && Number.isFinite(Number(setRow.value))) {
            setRenewalWindowDays(Number(setRow.value));
          }
        }
      } catch (e) {
        console.warn("Failed to load feature rules:", e);
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    loadData();
    return () => {
      mounted = false;
    };
  }, []);

  // Update rule toggle
  const handleToggleAccessLevel = (key: string) => {
    triggerHaptic("light");
    playClickSound();
    setRules((prev) => {
      const current = prev[key];
      if (!current) return prev;
      const nextLevel = current.access_level === "free" ? "premium" : "free";
      return {
        ...prev,
        [key]: {
          ...current,
          access_level: nextLevel,
          free_daily_limit: nextLevel === "free" ? null : (current.free_daily_limit ?? 3),
        },
      };
    });
  };

  const handleToggleEnabled = (key: string) => {
    triggerHaptic("light");
    playClickSound();
    setRules((prev) => {
      const current = prev[key];
      if (!current) return prev;
      return {
        ...prev,
        [key]: {
          ...current,
          is_enabled: !current.is_enabled,
        },
      };
    });
  };

  const handleDailyLimitChange = (key: string, value: string) => {
    const num = value === "" ? null : parseInt(value, 10);
    setRules((prev) => {
      const current = prev[key];
      if (!current) return prev;
      return {
        ...prev,
        [key]: {
          ...current,
          free_daily_limit: Number.isNaN(num) ? null : num,
        },
      };
    });
  };

  // Save all rules to cloud
  const handleSaveAllRules = async () => {
    triggerHaptic("medium");
    playClickSound();
    setIsSaving(true);
    let successCount = 0;
    try {
      for (const rule of Object.values(rules)) {
        const res = await saveFeatureRuleToCloud(rule);
        if (res.success) successCount++;
      }

      // Save renewal window days
      if (isSupabaseConfigured()) {
        await supabase.from("app_settings").upsert({
          key: "subscription_renewal_window_days",
          value: renewalWindowDays,
          description: "Days before expiry when student is permitted to renew plan",
          updated_at: new Date().toISOString(),
          updated_by: adminEmail,
        }, { onConflict: "key" });
      }

      triggerHaptic("success");
      showAppToast(`फ़ीचर सेटिंग्स Supabase पर सफलतापूर्वक अपडेट हो गईं! (${successCount} फ़ीचर्स)`, "success");
    } catch (err: any) {
      triggerHaptic("warning");
      showAppToast(`सेव करने में त्रुटि: ${err?.message || "Unknown error"}`, "error");
    } finally {
      setIsSaving(false);
    }
  };

  // Search users for VIP inspection & manual grant
  const handleSearchUsers = async () => {
    if (!searchQuery.trim() || !isSupabaseConfigured()) return;
    setIsSearchingUsers(true);
    try {
      let q = supabase
        .from("profiles")
        .select("id, email, display_name, is_premium, premium_plan, premium_until, vip_expiry")
        .limit(10);
      const orFilter = buildIlikeOrFilter(["email", "display_name"], searchQuery);
      if (orFilter) q = q.or(orFilter);
      const { data, error } = await q;

      if (!error && data) {
        setSearchResults(
          data.map((d: any) => ({
            id: d.id,
            email: d.email || "No email",
            displayName: d.display_name || "Student",
            isPremium: Boolean(d.is_premium),
            premiumPlan: d.premium_plan,
            premiumUntil: d.premium_until,
            vipExpiry: d.vip_expiry,
          }))
        );
      }
    } catch (err) {
      console.warn("User search failed:", err);
    } finally {
      setIsSearchingUsers(false);
    }
  };

  // Admin Manual Grant Subscription
  const handleGrantSubscription = async () => {
    if (!selectedUser || !isSupabaseConfigured()) return;
    setIsGranting(true);
    triggerHaptic("medium");
    try {
      const { data, error } = await supabase.rpc("admin_grant_user_subscription", {
        p_target_user_id: selectedUser.id,
        p_plan_id: grantPlanId,
        p_days: grantDays,
        p_notes: grantNotes || `Granted by ${adminEmail}`,
      });

      if (error) throw error;
      triggerHaptic("success");
      showAppToast(`सफलतापूर्वक ${selectedUser.displayName} को VIP प्रदान किया गया!`, "success");
      setSelectedUser(null);
      handleSearchUsers();
    } catch (err: any) {
      triggerHaptic("warning");
      showAppToast(`अनुदान विफल: ${err.message}`, "error");
    } finally {
      setIsGranting(false);
    }
  };

  // Admin Manual Revoke Subscription
  const handleRevokeSubscription = async (user: UserSearchResult) => {
    if (!isSupabaseConfigured()) return;
    if (!confirm(`क्या आप सचमुच ${user.displayName} (${user.email}) का VIP समाप्त करना चाहते हैं?`)) return;
    triggerHaptic("warning");
    try {
      const { error } = await supabase.rpc("admin_revoke_user_subscription", {
        p_target_user_id: user.id,
        p_notes: `Revoked by ${adminEmail}`,
      });

      if (error) throw error;
      triggerHaptic("success");
      showAppToast(`${user.displayName} का VIP रद्द कर दिया गया।`, "info");
      handleSearchUsers();
    } catch (err: any) {
      showAppToast(`रद्द करना विफल: ${err.message}`, "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Global Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-amber-500" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              Feature Access & Paywall Control
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            प्रत्येक फ़ीचर का एक्सेस स्तर (Free vs Premium) और दैनिक सीमा तय करें। परिवर्तन बिना नए APK के तुरंत प्रभावी होंगे।
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveAllRules}
            disabled={isSaving || isLoading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 active:scale-95 text-white font-black text-xs shadow-md shadow-amber-500/20 transition-all cursor-pointer disabled:opacity-50"
          >
            {isSaving ? (
              <RotateCw className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>Save Feature Rules</span>
          </button>
        </div>
      </div>

      {/* Renewal Window Setting Card */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-purple-500" />
              Subscription Renewal Window (दिन)
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              प्लान समाप्ति से कितने दिन पहले छात्र को नया प्लान खरीदने / रिन्यू करने की अनुमति होगी।
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={60}
              value={renewalWindowDays}
              onChange={(e) => setRenewalWindowDays(Math.max(1, parseInt(e.target.value, 10) || 7))}
              className="w-20 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-center font-bold text-sm"
            />
            <span className="text-xs font-semibold text-slate-500">दिन</span>
          </div>
        </div>
      </div>

      {/* Feature Access Matrix Table */}
      <div className="overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Registered App Features ({Object.keys(rules).length})
          </span>
          <span className="text-[11px] text-slate-400">
            Limit: null = Unlimited Free, 0 = VIP Only, &gt;0 = Daily Limit
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {Object.values(rules)
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((rule) => {
              const isPrem = rule.access_level === "premium";
              return (
                <div
                  key={rule.feature_key}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2 rounded-xl mt-0.5 ${
                        isPrem
                          ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                          : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                      }`}
                    >
                      {isPrem ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {rule.title_hi}
                        </span>
                        <span className="text-xs text-slate-400">({rule.title_en})</span>
                        {!rule.is_enabled && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-500">
                            Disabled
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        Key: {rule.feature_key}
                      </div>
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex items-center flex-wrap gap-3 sm:gap-4 pl-10 sm:pl-0">
                    {/* Free vs Premium Toggle */}
                    <button
                      type="button"
                      onClick={() => handleToggleAccessLevel(rule.feature_key)}
                      className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                        isPrem
                          ? "bg-amber-500 text-white shadow-sm shadow-amber-500/30"
                          : "bg-emerald-500 text-white shadow-sm shadow-emerald-500/30"
                      }`}
                    >
                      {isPrem ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      <span>{isPrem ? "Premium (VIP)" : "100% Free"}</span>
                    </button>

                    {/* Daily Limit Input */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-400">Daily Limit:</span>
                      <input
                        type="number"
                        min={0}
                        placeholder="Limit (e.g. 3)"
                        value={rule.free_daily_limit ?? ""}
                        onChange={(e) => handleDailyLimitChange(rule.feature_key, e.target.value)}
                        className="w-24 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono"
                      />
                    </div>

                    {/* Enable / Disable Switch */}
                    <button
                      type="button"
                      onClick={() => handleToggleEnabled(rule.feature_key)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer border ${
                        rule.is_enabled
                          ? "bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-800"
                          : "bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/30 dark:border-rose-800"
                      }`}
                    >
                      {rule.is_enabled ? "Active" : "Paused"}
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* User Search & Manual VIP Grant / Revoke Desk */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-purple-500" />
            <h4 className="text-base font-black text-slate-900 dark:text-white">
              Student VIP Lookup & Manual Grant / Revoke
            </h4>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            किसी भी छात्र को ईमेल या नाम से सर्च करें, उनका सक्रिय प्लान देखें, या सीधे VIP पास दें / रद्द करें (ऑडिट टेबल में स्वतः लॉग होगा)।
          </p>
        </div>

        {/* Search Bar */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="सर्च करें ईमेल या नाम (e.g. student@gmail.com)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearchUsers()}
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleSearchUsers}
            disabled={isSearchingUsers}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isSearchingUsers ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>Search</span>
          </button>
        </div>

        {/* Search Results */}
        {searchResults.length > 0 && (
          <div className="overflow-hidden rounded-[20px] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {searchResults.map((user) => (
              <div key={user.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-800/30">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                      {user.displayName}
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {user.email}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        user.isPremium
                          ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                          : "bg-slate-200 dark:bg-slate-700 text-slate-500"
                      }`}
                    >
                      {user.isPremium ? "VIP Active" : "Free User"}
                    </span>
                  </div>
                  {user.isPremium && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Plan: {user.premiumPlan || "VIP"} | Expiry: {user.vipExpiry || user.premiumUntil ? new Date(user.vipExpiry || user.premiumUntil!).toLocaleDateString("hi-IN") : "No expiry"}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedUser(user)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Grant VIP</span>
                  </button>
                  {user.isPremium && (
                    <button
                      type="button"
                      onClick={() => handleRevokeSubscription(user)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Revoke VIP</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Manual Grant Modal Drawer */}
        {selectedUser && (
          <div className="p-4 rounded-[20px] bg-amber-500/10 border border-amber-500/30 space-y-3">
            <h5 className="font-bold text-xs text-amber-700 dark:text-amber-300">
              Grant VIP to: {selectedUser.displayName} ({selectedUser.email})
            </h5>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-500">Plan</label>
                <select
                  value={grantPlanId}
                  onChange={(e) => setGrantPlanId(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="monthly">1 Month Pass (30 Days)</option>
                  <option value="yearly">1 Year Super Pass (365 Days)</option>
                  <option value="lifetime">Lifetime VIP (3650 Days)</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-500">Duration (Days)</label>
                <input
                  type="number"
                  min={1}
                  value={grantDays}
                  onChange={(e) => setGrantDays(parseInt(e.target.value, 10) || 30)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-500">Reason / Notes</label>
                <input
                  type="text"
                  value={grantNotes}
                  onChange={(e) => setGrantNotes(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleGrantSubscription}
                disabled={isGranting}
                className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isGranting ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Confirm VIP Activation</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
