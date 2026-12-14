import React, { useState, useEffect } from "react";
import {
  Layers,
  Crown,
  Sliders,
  Shield,
  Clock,
  UserCheck,
  TrendingUp,
  History,
  Eye,
  RotateCw,
  Plus,
  Sparkles,
  Power,
} from "lucide-react";
import {
  SubscriptionPlan,
  FreePlanConfig,
  FeatureMatrixRule,
} from "../../../types/planManagement";
import {
  fetchSubscriptionPlans,
  saveSubscriptionPlan,
  duplicateSubscriptionPlan,
  archiveSubscriptionPlan,
  togglePlanStatus,
  reorderPlans,
  fetchFreePlanConfig,
  saveFreePlanConfig,
  fetchFeatureMatrix,
  saveAllFeatureMatrix,
  getLocalSubscriptionPlans,
  getLocalFreePlanConfig,
  getLocalFeatureMatrix,
} from "../../../services/payment/planManagementService";
import { PlanOverviewTab } from "./PlanOverviewTab";
import { PlanEditorModal } from "./PlanEditorModal";
import { FreePlanEditorTab } from "./FreePlanEditorTab";
import { FeaturePermissionMatrixTab } from "./FeaturePermissionMatrixTab";
import { UsageLimitConfigTab } from "./UsageLimitConfigTab";
import { StudentPlanAssignmentTab } from "./StudentPlanAssignmentTab";
import { SubscriptionAnalyticsTab } from "./SubscriptionAnalyticsTab";
import { PlanChangeHistoryTab } from "./PlanChangeHistoryTab";
import { PreviewStudentExperienceTab } from "./PreviewStudentExperienceTab";
import { triggerHaptic, playClickSound } from "../../../utils/audioFeedback";
import { triggerAdminToast } from "../../../utils/adminToast";
import {
  getLocalMonetizationConfig,
  fetchMonetizationConfigFromCloud,
  saveMonetizationConfigToCloud,
} from "../../../services/payment/premiumConfigService";

export type PlanManagementTab =
  | "overview"
  | "free"
  | "matrix"
  | "limits"
  | "assignment"
  | "analytics"
  | "history"
  | "preview";

interface PlanManagementDashboardProps {
  adminEmail?: string;
}

export const PlanManagementDashboard: React.FC<PlanManagementDashboardProps> = ({
  adminEmail = "admin",
}) => {
  const [activeTab, setActiveTab] = useState<PlanManagementTab>("overview");
  const [plans, setPlans] = useState<SubscriptionPlan[]>(() => getLocalSubscriptionPlans());
  const [freeConfig, setFreeConfig] = useState<FreePlanConfig>(() => getLocalFreePlanConfig());
  const [matrix, setMatrix] = useState<FeatureMatrixRule[]>(() => getLocalFeatureMatrix());
  const [vipProgramOn, setVipProgramOn] = useState<boolean>(() => getLocalMonetizationConfig().vip_enabled);
  const [togglingVip, setTogglingVip] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);

  // Load cloud data on mount
  const loadAll = async () => {
    setIsLoading(true);
    try {
      const [loadedPlans, loadedFree, loadedMatrix, monCfg] = await Promise.all([
        fetchSubscriptionPlans(),
        fetchFreePlanConfig(),
        fetchFeatureMatrix(),
        fetchMonetizationConfigFromCloud(),
      ]);
      setPlans(loadedPlans);
      setFreeConfig(loadedFree);
      setMatrix(loadedMatrix);
      setVipProgramOn(monCfg.vip_enabled === true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAll();

    const handlePlansUpdated = (e: any) => {
      if (e.detail) setPlans(e.detail);
    };
    const handleFreeUpdated = (e: any) => {
      if (e.detail) setFreeConfig(e.detail);
    };
    const handleFeaturesUpdated = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) setMatrix(e.detail);
    };
    const handleMonetizationUpdated = (e: any) => {
      if (e.detail && typeof e.detail.vip_enabled === "boolean") {
        setVipProgramOn(e.detail.vip_enabled);
      }
    };

    window.addEventListener("disha_plans_updated", handlePlansUpdated);
    window.addEventListener("disha_free_config_updated", handleFreeUpdated);
    window.addEventListener("disha_features_updated", handleFeaturesUpdated);
    window.addEventListener("disha_monetization_updated", handleMonetizationUpdated);

    return () => {
      window.removeEventListener("disha_plans_updated", handlePlansUpdated);
      window.removeEventListener("disha_free_config_updated", handleFreeUpdated);
      window.removeEventListener("disha_features_updated", handleFeaturesUpdated);
      window.removeEventListener("disha_monetization_updated", handleMonetizationUpdated);
    };
  }, []);

  const handleToggleGlobalVip = async () => {
    setTogglingVip(true);
    triggerHaptic("medium");
    const nextEnabled = !vipProgramOn;
    const current = getLocalMonetizationConfig();
    const res = await saveMonetizationConfigToCloud(
      { ...current, vip_enabled: nextEnabled },
      adminEmail
    );
    setTogglingVip(false);
    if (res.success) {
      setVipProgramOn(nextEnabled);
      triggerAdminToast(
        nextEnabled
          ? "Premium Plans are now ON across the User App."
          : "Premium Plans are now OFF (completely hidden) across the User App.",
        nextEnabled ? "success" : "warning"
      );
    } else {
      triggerAdminToast(res.error || "Failed to update Premium Plans switch", "error");
    }
  };

  // Plan Handlers
  const handleOpenCreate = () => {
    setEditingPlan(null);
    setIsEditorOpen(true);
  };

  const handleOpenEdit = (plan: SubscriptionPlan) => {
    setEditingPlan(plan);
    setIsEditorOpen(true);
  };

  const handleSavePlan = async (plan: SubscriptionPlan): Promise<boolean> => {
    const res = await saveSubscriptionPlan(plan, adminEmail);
    if (res.success) {
      loadAll();
      return true;
    }
    return false;
  };

  const handleDuplicatePlan = async (planId: string) => {
    await duplicateSubscriptionPlan(planId, adminEmail);
    loadAll();
  };

  const handleTogglePlanActive = async (planId: string, currentActive: boolean) => {
    await togglePlanStatus(planId, !currentActive, adminEmail);
    loadAll();
  };

  const handleArchivePlan = async (planId: string) => {
    await archiveSubscriptionPlan(planId, adminEmail);
    loadAll();
  };

  const handleReorderPlans = async (orderedIds: string[]) => {
    await reorderPlans(orderedIds, adminEmail);
    loadAll();
  };

  const handleSaveFreePlan = async (
    config: FreePlanConfig,
    options?: { publish?: boolean; releaseNotes?: string }
  ): Promise<boolean> => {
    const res = await saveFreePlanConfig(config, adminEmail, options);
    if (res.success && res.config) {
      setFreeConfig(res.config);
      loadAll();
      return true;
    }
    return false;
  };

  const handleSaveMatrix = async (rules: FeatureMatrixRule[]): Promise<boolean> => {
    const res = await saveAllFeatureMatrix(rules, adminEmail);
    if (res.success) {
      setMatrix(rules);
      return true;
    }
    return false;
  };

  const NAV_ITEMS: { id: PlanManagementTab; label: string; icon: any }[] = [
    { id: "overview", label: "Plans", icon: Layers },
    { id: "free", label: "Free Plan", icon: Shield },
    { id: "matrix", label: "Matrix", icon: Sliders },
    { id: "limits", label: "Limits", icon: Clock },
    { id: "assignment", label: "Assign", icon: UserCheck },
    { id: "analytics", label: "Revenue", icon: TrendingUp },
    { id: "history", label: "History", icon: History },
    { id: "preview", label: "Preview", icon: Eye },
  ];

  return (
    <div className="space-y-4">
      {/* Minimalist Header */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
            VIP &amp; Plans
          </h2>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-black shrink-0">
            Live Sync
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={togglingVip}
            onClick={handleToggleGlobalVip}
            className={`h-9 px-3 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-ui cursor-pointer disabled:opacity-50 ${
              vipProgramOn
                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300"
            }`}
            title="Master switch to show or hide all Premium Plans across the entire User App"
          >
            <Power className="w-3.5 h-3.5" />
            <span>Plans: {vipProgramOn ? "ON" : "OFF"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              loadAll();
            }}
            disabled={isLoading}
            aria-label="Reload plans from cloud"
            className="h-9 w-9 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-disha-purple" : ""}`} />
          </button>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="h-9 px-3.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-ui active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Plan</span>
          </button>
        </div>
      </div>

      {/* Responsive Navigation: 4x2 grid on mobile, 8-col single row on desktop */}
      <div className="grid grid-cols-4 lg:grid-cols-8 gap-1 p-1 bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setActiveTab(item.id);
              }}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-bold transition-ui cursor-pointer ${
                isActive
                  ? "bg-disha-purple text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Tab Content */}
      {activeTab === "overview" && (
        <PlanOverviewTab
          plans={plans}
          onOpenCreate={handleOpenCreate}
          onOpenEdit={handleOpenEdit}
          onDuplicate={handleDuplicatePlan}
          onToggleActive={handleTogglePlanActive}
          onArchive={handleArchivePlan}
          onReorder={handleReorderPlans}
        />
      )}

      {activeTab === "free" && (
        <FreePlanEditorTab
          config={freeConfig}
          adminEmail={adminEmail}
          onSave={handleSaveFreePlan}
          onReload={loadAll}
        />
      )}

      {activeTab === "matrix" && (
        <FeaturePermissionMatrixTab
          matrix={matrix}
          onSave={handleSaveMatrix}
        />
      )}

      {activeTab === "limits" && (
        <UsageLimitConfigTab
          adminEmail={adminEmail}
        />
      )}

      {activeTab === "assignment" && (
        <StudentPlanAssignmentTab
          plans={plans}
          adminEmail={adminEmail}
        />
      )}

      {activeTab === "analytics" && (
        <SubscriptionAnalyticsTab
          plans={plans}
          adminEmail={adminEmail}
        />
      )}

      {activeTab === "history" && (
        <PlanChangeHistoryTab />
      )}

      {activeTab === "preview" && (
        <PreviewStudentExperienceTab />
      )}

      {/* Plan Create / Edit Modal */}
      <PlanEditorModal
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        plan={editingPlan}
        onSave={handleSavePlan}
      />
    </div>
  );
};

export default PlanManagementDashboard;
