// ============================================================================
// DISHA PYQ – Plan Management & Feature Access Control Types
// ============================================================================

export type PlanType =
  | "free"
  | "trial"
  | "monthly"
  | "quarterly"
  | "half_yearly"
  | "yearly"
  | "lifetime"
  | "custom";

export type FeatureAccessLevel = "free" | "premium" | "both" | "disabled";

export type FeatureCategory = "practice" | "tests" | "analytics" | "tools" | "general";

export interface SubscriptionPlan {
  id: string;
  type: PlanType;
  name: string;
  hindiName: string;
  amount: number;
  originalAmount: number;
  durationDays: number;
  durationType: "days" | "lifetime";
  tag?: string;
  benefits: string[];
  featurePermissions: Record<
    string,
    {
      allowed: boolean;
      dailyLimit?: number | null;
      monthlyLimit?: number | null;
    }
  >;
  isPopular: boolean;
  isAutoPay: boolean;
  isActive: boolean;
  isArchived: boolean;
  displayOrder: number;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface FreePlanConfig {
  id: "free";
  name: string;
  hindiName: string;
  configVersion?: number;
  status?: "draft" | "published";
  lastPublishedAt?: string;
  syncSource?: "cloud" | "local";
  questionLimitDaily: number | null;
  questionLimitMonthly: number | null;
  mockTestLimitDaily: number | null;
  mockTestLimitMonthly: number | null;
  bookmarksMax: number | null;
  testHistoryRetentionDays: number | null;
  accessibleFeatures: string[];
  featureLimits: Record<
    string,
    {
      daily?: number | null;
      monthly?: number | null;
      unlimited?: boolean;
    }
  >;
  updatedAt?: string;
  updatedBy?: string;
}

export interface FreePlanVersionRecord {
  id: string;
  versionNumber: number;
  status: "draft" | "published" | "archived" | "rolled_back";
  configPayload: FreePlanConfig;
  releaseNotes: string;
  createdByEmail?: string | null;
  publishedByEmail?: string | null;
  publishedAt?: string | null;
  createdAt: string;
}

export interface FeatureMatrixRule {
  featureKey: string;
  category: FeatureCategory;
  titleHi: string;
  titleEn: string;
  accessLevel: FeatureAccessLevel;
  dailyLimit: number | null; // null = unlimited, 0 = locked
  monthlyLimit: number | null;
  freeDailyLimit?: number | null; // backwards compatibility
  upgradeRequired: boolean;
  customLockMessage: string | null;
  tierOverrides?: Record<
    string,
    {
      allowed?: boolean;
      dailyLimit?: number | null;
      monthlyLimit?: number | null;
    }
  >;
  isEnabled: boolean;
  sortOrder: number;
  updatedAt?: string;
}

export interface PlanAuditLog {
  id: string;
  action:
    | "PLAN_CREATE"
    | "PLAN_UPDATE"
    | "PLAN_ARCHIVE"
    | "PLAN_ACTIVATE"
    | "PLAN_DEACTIVATE"
    | "FEATURE_MATRIX_UPDATE"
    | "FREE_PLAN_UPDATE"
    | "PRICING_CHANGE"
    | "PLAN_REORDER";
  targetType: "plan" | "feature" | "free_tier" | "pricing";
  targetId: string;
  details: any;
  performedBy?: string;
  performedByEmail?: string;
  createdAt: string;
}

export interface StudentPlanAssignment {
  userId: string;
  email: string;
  displayName: string;
  phone?: string;
  isPremium: boolean;
  currentPlanId: string;
  currentPlanName: string;
  startsAt?: string;
  expiresAt?: string;
  status: "active" | "expired" | "free";
}

export interface PlanRevenueMetrics {
  totalRevenue: number;
  activeSubscribers: number;
  freeUsers: number;
  mrr: number;
  planBreakdown: Record<string, { count: number; revenue: number }>;
}
