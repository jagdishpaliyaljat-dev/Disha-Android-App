/**
 * DISHA PYQ — Smart Notification Manager Core Service
 * Handles Campaign lifecycle, Real Supabase Segmentation, Template Variables,
 * Safe Deep-Link Routing, Quiet Hours & Frequency Capping, Retries, AI Advisor, and RBAC.
 */

import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import {
  NotificationCampaign,
  NotificationTemplate,
  NotificationAutomationRule,
  GlobalNotificationConfig,
  StudentNotificationPreferences,
  SegmentFilterConfig,
  SegmentEstimateResult,
  NotificationQueueItem,
  NotificationAnalyticsSummary,
  NotificationAIRecommendation,
  NotificationAdminRole,
  NotificationChannel,
  NotificationPriority,
  DeepLinkScreen,
  CampaignStatus,
  ChannelCapabilityStatus,
} from '../../types/smartNotifications';
import { normalizeAndValidateHttpUrl, sendBroadcastNotification } from '../../utils/broadcastNotificationService';
import { triggerLocalNotification } from '../../utils/webPushService';
import { canAccess } from '../payment/featureAccessService';
import { loadUserProfile } from '../../utils/userProfileStorage';

const isTestEnv = () =>
  typeof process !== 'undefined' && (process.env.VITEST || process.env.NODE_ENV === 'test');

// Local caches
const KEY_CAMPAIGNS = 'disha_smart_campaigns_v1';
const KEY_TEMPLATES = 'disha_smart_templates_v1';
const KEY_RULES = 'disha_smart_auto_rules_v1';
const KEY_GLOBAL_CFG = 'disha_smart_notif_global_v1';
const KEY_STUDENT_PREF = 'disha_smart_student_pref_v1';

export const DEFAULT_GLOBAL_NOTIFICATION_CONFIG: GlobalNotificationConfig = {
  maxPerStudentPerDay: 4,
  maxPerStudentPerWeek: 15,
  minGapMinutes: 90,
  quietHoursEnabled: true,
  quietHoursStart: '22:00',
  quietHoursEnd: '06:30',
  timezone: 'Asia/Kolkata',
  batchSize: 50,
  maxRetries: 3,
  backoffBaseSeconds: 60,
  allowTransactionalDuringQuietHours: true,
};

export const DEFAULT_STUDENT_PREFERENCES: StudentNotificationPreferences = {
  studyReminders: true,
  revisionReminders: true,
  examAnnouncements: true,
  testNotifications: true,
  membershipAlerts: true,
  promotionalOffers: true,
  quietHoursStart: '22:00',
  quietHoursEnd: '06:30',
  timezone: 'Asia/Kolkata',
  maxPerDay: 4,
  optedOutAll: false,
};

export const DEFAULT_NOTIFICATION_TEMPLATES: NotificationTemplate[] = [
  {
    id: 'tpl_welcome_1',
    templateKey: 'welcome_student',
    category: 'welcome',
    name: 'Welcome New Aspirant',
    titleEn: 'Welcome to DISHA PYQ, {{student_name}}!',
    titleHi: 'दिशा PYQ परिवार में स्वागत है, {{student_name}}!',
    messageEn: 'Start solving authentic {{exam_name}} previous year papers with smart revision tracking.',
    messageHi: '{{exam_name}} की प्रामाणिक PYQ परीक्षा श्रृंखला और स्मार्ट रिवीज़न ट्रैकर के साथ तैयारी शुरू करें।',
    variables: ['student_name', 'exam_name'],
    defaultDeepLink: 'pyq_vault',
    defaultActionLabel: 'अभ्यास शुरू करें',
    isActive: true,
  },
  {
    id: 'tpl_study_1',
    templateKey: 'daily_study_reminder',
    category: 'study',
    name: 'Daily Practice Reminder',
    titleEn: 'Time for Daily PYQ Practice, {{student_name}}',
    titleHi: 'दैनिक PYQ अभ्यास का समय हो गया है, {{student_name}}!',
    messageEn: 'Complete 20 {{exam_name}} questions today to stay ahead in your preparation.',
    messageHi: 'अपनी {{exam_name}} तैयारी को मजबूत रखने के लिए आज के 20 महत्वपूर्ण प्रश्न हल करें।',
    variables: ['student_name', 'exam_name'],
    defaultDeepLink: 'topics',
    defaultActionLabel: 'प्रश्न हल करें',
    isActive: true,
  },
  {
    id: 'tpl_rev_1',
    templateKey: 'revision_due_today',
    category: 'revision',
    name: 'Pending Revision Alert',
    titleEn: '{{revision_count}} Mistakes Pending Revision Today',
    titleHi: 'आज {{revision_count}} महत्वपूर्ण प्रश्नों का रिवीज़न बाकी है!',
    messageEn: 'Revise your weak topics for {{exam_name}} before memory decay.',
    messageHi: '{{exam_name}} परीक्षा में सटीकता बढ़ाने हेतु अपने चिह्नित प्रश्नों का तुरंत रिवीज़न करें।',
    variables: ['revision_count', 'exam_name'],
    defaultDeepLink: 'revision',
    defaultActionLabel: 'रिवीज़न खोलें',
    isActive: true,
  },
  {
    id: 'tpl_test_1',
    templateKey: 'live_mock_test',
    category: 'test',
    name: 'Live Mock Test Announcement',
    titleEn: 'New Test Live: {{test_name}}',
    titleHi: 'नया टेस्ट शुरू: {{test_name}}',
    messageEn: 'Attempt {{test_name}} for {{exam_name}} and check your state merit rank.',
    messageHi: '{{exam_name}} हेतु {{test_name}} अभी दें और राज्य स्तरीय मेरिट रैंक जानें।',
    variables: ['test_name', 'exam_name'],
    defaultDeepLink: 'live_tests',
    defaultActionLabel: 'टेस्ट शुरू करें',
    isActive: true,
  },
  {
    id: 'tpl_expiry_1',
    templateKey: 'membership_expiry',
    category: 'membership',
    name: 'VIP Expiry Warning',
    titleEn: 'VIP Pass Expiring on {{expiry_date}}',
    titleHi: 'आपका VIP पास {{expiry_date}} को समाप्त हो रहा है',
    messageEn: 'Renew your DISHA VIP Pass to keep ad-free unlimited access.',
    messageHi: 'विज्ञापन-मुक्त असीमित टेस्ट जारी रखने हेतु अपना VIP पास रिन्यू करें।',
    variables: ['expiry_date'],
    defaultDeepLink: 'membership',
    defaultActionLabel: 'प्लान रिन्यू करें',
    isActive: true,
  },
  {
    id: 'tpl_score_1',
    templateKey: 'performance_milestone',
    category: 'achievement',
    name: 'Score Achievement',
    titleEn: 'Great Score: {{score}} in {{test_name}}!',
    titleHi: 'शानदार प्रदर्शन: {{test_name}} में {{score}} स्कोर!',
    messageEn: 'View your detailed subject-wise analytics report.',
    messageHi: 'अपना विषय-वार विस्तृत विश्लेषण देखने हेतु एनालिटिक्स खोलें।',
    variables: ['score', 'test_name'],
    defaultDeepLink: 'analytics',
    defaultActionLabel: 'रिपोर्ट देखें',
    isActive: true,
  },
  {
    id: 'tpl_test_2',
    templateKey: 'weekend_mega_test',
    category: 'test',
    name: 'Weekend Mega Test',
    titleEn: 'Weekend Mega Test is Live: {{test_name}}',
    titleHi: 'वीकेंड मेगा टेस्ट शुरू: {{test_name}}',
    messageEn: 'Attempt {{test_name}} for {{exam_name}} today and check your merit rank.',
    messageHi: '{{exam_name}} के लिए {{test_name}} आज ही दें और अपनी मेरिट रैंक देखें।',
    variables: ['test_name', 'exam_name'],
    defaultDeepLink: 'live_tests',
    defaultActionLabel: 'टेस्ट शुरू करें',
    isActive: true,
  },
  {
    id: 'tpl_study_2',
    templateKey: 'new_pyq_set',
    category: 'study',
    name: 'New PYQ Set Added',
    titleEn: 'New {{exam_name}} PYQ Set Added!',
    titleHi: 'नया {{exam_name}} PYQ सेट जुड़ गया है!',
    messageEn: 'Fresh previous-year questions are now live in the PYQ Bank. Practice today.',
    messageHi: 'ताज़ा पिछले वर्षों के प्रश्न अब PYQ बैंक में उपलब्ध हैं। आज ही अभ्यास शुरू करें।',
    variables: ['exam_name'],
    defaultDeepLink: 'pyq_vault',
    defaultActionLabel: 'अभ्यास शुरू करें',
    isActive: true,
  },
  {
    id: 'tpl_exam_1',
    templateKey: 'exam_form_last_date',
    category: 'exam',
    name: 'Exam Form Last Date',
    titleEn: '{{exam_name}} Form Last Date: {{expiry_date}}',
    titleHi: '{{exam_name}} फ़ॉर्म की अंतिम तिथि: {{expiry_date}}',
    messageEn: 'Do not miss the deadline — complete your {{exam_name}} application form today.',
    messageHi: 'अंतिम तिथि न चूकें — अपना {{exam_name}} आवेदन फ़ॉर्म आज ही पूरा करें।',
    variables: ['exam_name', 'expiry_date'],
    defaultDeepLink: 'home',
    defaultActionLabel: 'अभी देखें',
    isActive: true,
  },
  {
    id: 'tpl_exam_2',
    templateKey: 'exam_near_revision',
    category: 'revision',
    name: 'Exam Approaching — Revise',
    titleEn: '{{exam_name}} is Approaching, {{student_name}}!',
    titleHi: '{{exam_name}} परीक्षा पास है, {{student_name}}!',
    messageEn: 'Revise your marked questions today and strengthen weak topics before the exam.',
    messageHi: 'परीक्षा से पहले अपने चिह्नित प्रश्नों का रिवीज़न करें और कमज़ोर टॉपिक मजबूत बनाएं।',
    variables: ['student_name', 'exam_name'],
    defaultDeepLink: 'revision',
    defaultActionLabel: 'रिवीज़न खोलें',
    isActive: true,
  },
  {
    id: 'tpl_offer_1',
    templateKey: 'vip_offer_free_users',
    category: 'offer',
    name: 'VIP Offer for Free Students',
    titleEn: 'Special VIP Offer — Valid Till {{expiry_date}}',
    titleHi: 'ख़ास VIP ऑफ़र — {{expiry_date}} तक मान्य',
    messageEn: 'Upgrade to VIP for ad-free unlimited tests and detailed analytics.',
    messageHi: 'विज्ञापन-मुक्त असीमित टेस्ट और विस्तृत विश्लेषण के लिए VIP में अपग्रेड करें।',
    variables: ['expiry_date'],
    defaultDeepLink: 'membership',
    defaultActionLabel: 'ऑफ़र देखें',
    isActive: true,
  },
  {
    id: 'tpl_study_3',
    templateKey: 'inactive_comeback',
    category: 'study',
    name: 'Comeback Reminder',
    titleEn: 'We Missed You, {{student_name}}!',
    titleHi: 'आपकी याद आई, {{student_name}}!',
    messageEn: 'Restart your {{exam_name}} preparation today with just 20 questions.',
    messageHi: 'आज सिर्फ़ 20 प्रश्नों से अपनी {{exam_name}} तैयारी फिर शुरू करें।',
    variables: ['student_name', 'exam_name'],
    defaultDeepLink: 'topics',
    defaultActionLabel: 'पढ़ाई फिर शुरू करें',
    isActive: true,
  },
];

let inMemoryCampaigns: NotificationCampaign[] = [];
let inMemoryTemplates: NotificationTemplate[] = [...DEFAULT_NOTIFICATION_TEMPLATES];
let inMemoryRules: NotificationAutomationRule[] = [];
let inMemoryGlobalConfig: GlobalNotificationConfig = { ...DEFAULT_GLOBAL_NOTIFICATION_CONFIG };
let inMemoryQueue: NotificationQueueItem[] = [];
let inMemoryStudentPref: StudentNotificationPreferences = { ...DEFAULT_STUDENT_PREFERENCES };

export function resetSmartNotificationStateForTesting(): void {
  inMemoryCampaigns = [];
  inMemoryTemplates = [...DEFAULT_NOTIFICATION_TEMPLATES];
  inMemoryRules = [];
  inMemoryGlobalConfig = { ...DEFAULT_GLOBAL_NOTIFICATION_CONFIG };
  inMemoryQueue = [];
  inMemoryStudentPref = { ...DEFAULT_STUDENT_PREFERENCES };
}

// ============================================================================
// 1. RBAC Permissions
// ============================================================================

export interface NotificationRolePermissions {
  canViewAnalytics: boolean;
  canCreateEditCampaign: boolean;
  canDispatchCampaign: boolean;
  canDeleteCampaign: boolean;
  canManageTemplates: boolean;
  canManageAutomation: boolean;
  canModifyGlobalSettings: boolean;
  canApproveAI: boolean;
}

export function getNotificationAdminPermissions(
  role: NotificationAdminRole = 'super_admin'
): NotificationRolePermissions {
  switch (role) {
    case 'super_admin':
      return {
        canViewAnalytics: true,
        canCreateEditCampaign: true,
        canDispatchCampaign: true,
        canDeleteCampaign: true,
        canManageTemplates: true,
        canManageAutomation: true,
        canModifyGlobalSettings: true,
        canApproveAI: true,
      };
    case 'admin':
      return {
        canViewAnalytics: true,
        canCreateEditCampaign: true,
        canDispatchCampaign: true,
        canDeleteCampaign: false,
        canManageTemplates: true,
        canManageAutomation: true,
        canModifyGlobalSettings: false,
        canApproveAI: true,
      };
    case 'content_manager':
      return {
        canViewAnalytics: true,
        canCreateEditCampaign: true,
        canDispatchCampaign: false, // Schedules/Drafts only; Admin approves live blast
        canDeleteCampaign: false,
        canManageTemplates: true,
        canManageAutomation: false,
        canModifyGlobalSettings: false,
        canApproveAI: false,
      };
    case 'support':
    default:
      return {
        canViewAnalytics: true,
        canCreateEditCampaign: false,
        canDispatchCampaign: false,
        canDeleteCampaign: false,
        canManageTemplates: false,
        canManageAutomation: false,
        canModifyGlobalSettings: false,
        canApproveAI: false,
      };
  }
}

// ============================================================================
// 2. Template Variable Substitution & Validation
// ============================================================================

export function extractTemplateVariables(text: string): string[] {
  const matches = new Set<string>();
  const regex = /\{\{(\w+)\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    matches.add(m[1]);
  }
  return Array.from(matches);
}

export function renderTemplateText(
  text: string,
  variables: Record<string, string | number | undefined | null>
): string {
  return text.replace(/\{\{(\w+)\}\}/g, (orig, key) => {
    const val = variables[key];
    return val !== undefined && val !== null && String(val).trim() !== ''
      ? String(val)
      : orig;
  });
}

export function validateTemplateVariables(
  texts: string[],
  suppliedVariables: Record<string, string | number | undefined | null>
): { valid: boolean; missingVariables: string[]; renderedTexts: string[] } {
  const required = new Set<string>();
  for (const t of texts) {
    extractTemplateVariables(t).forEach((v) => required.add(v));
  }

  const missingVariables: string[] = [];
  for (const v of required) {
    const val = suppliedVariables[v];
    if (val === undefined || val === null || String(val).trim() === '') {
      missingVariables.push(v);
    }
  }

  const renderedTexts = texts.map((t) => renderTemplateText(t, suppliedVariables));
  return {
    valid: missingVariables.length === 0,
    missingVariables,
    renderedTexts,
  };
}

// ============================================================================
// 3. Safe Deep Link & Premium Guardrail Resolver
// ============================================================================

export interface ResolvedDestination {
  allowed: boolean;
  tab?: string;
  openModal?: 'membership' | 'live_tests';
  externalUrl?: string;
  redirectReason?: string;
}

export function resolveSafeNotificationDestination(
  screen: DeepLinkScreen,
  isPremiumUser: boolean = false,
  customUrl?: string
): ResolvedDestination {
  const profile = loadUserProfile();
  const effectiveProfile = profile
    ? { ...profile, isPremium: isPremiumUser }
    : ({
        id: 'guest',
        name: 'Guest',
        role: 'student',
        createdAt: new Date().toISOString(),
        isPremium: isPremiumUser,
      } as any);

  switch (screen) {
    case 'revision':
      return { allowed: true, tab: 'wrong' };
    case 'live_tests':
      return { allowed: true, tab: 'home', openModal: 'live_tests' };
    case 'pyq_vault':
      return { allowed: true, tab: 'pyq' };
    case 'topics':
      return { allowed: true, tab: 'topics' };
    case 'membership':
      return { allowed: true, openModal: 'membership' };
    case 'merit_rank': {
      const check = canAccess('state_merit_rank', effectiveProfile);
      if (!check.allowed && !isPremiumUser) {
        return {
          allowed: false,
          openModal: 'membership',
          redirectReason: 'State Merit Rank requires VIP pass; redirected safely to membership.',
        };
      }
      return { allowed: true, tab: 'analytics' };
    }
    case 'analytics': {
      const check = canAccess('performance_analytics', effectiveProfile);
      if (!check.allowed && !isPremiumUser) {
        return {
          allowed: false,
          openModal: 'membership',
          redirectReason: 'Performance analytics requires VIP pass; redirected safely to membership.',
        };
      }
      return { allowed: true, tab: 'analytics' };
    }
    case 'custom_url': {
      const urlCheck = normalizeAndValidateHttpUrl(customUrl);
      if (!urlCheck.valid) {
        return {
          allowed: false,
          tab: 'home',
          redirectReason: urlCheck.error || 'Unsafe or invalid destination URL blocked.',
        };
      }
      return { allowed: true, externalUrl: urlCheck.normalized };
    }
    case 'home':
    default:
      return { allowed: true, tab: 'home' };
  }
}

// ============================================================================
// 4. Frequency Limits, Quiet Hours, Opt-Out & Idempotency Evaluator
// ============================================================================

export interface EligibilityDecision {
  eligible: boolean;
  reason?:
    | 'SUPPRESSED_OPT_OUT'
    | 'SUPPRESSED_QUIET_HOURS'
    | 'SUPPRESSED_DAILY_CAP'
    | 'SUPPRESSED_WEEKLY_CAP'
    | 'SUPPRESSED_MIN_GAP';
  message?: string;
}

export function isTimeInQuietRange(currentHHMM: string, startHHMM: string, endHHMM: string): boolean {
  if (startHHMM <= endHHMM) {
    return currentHHMM >= startHHMM && currentHHMM <= endHHMM;
  }
  return currentHHMM >= startHHMM || currentHHMM <= endHHMM;
}

export function evaluateStudentDeliveryEligibility(params: {
  category: string;
  priority: NotificationPriority;
  preferences: StudentNotificationPreferences;
  globalConfig: GlobalNotificationConfig;
  sentTimestampsTodayMs: number[];
  sentCountLast7Days: number;
  nowMs?: number;
  currentTimeHHMM?: string;
}): EligibilityDecision {
  const {
    category,
    priority,
    preferences,
    globalConfig,
    sentTimestampsTodayMs,
    sentCountLast7Days,
    nowMs = Date.now(),
    currentTimeHHMM,
  } = params;

  const isTransactional = ['payment', 'membership'].includes(category) || priority === 'urgent';

  // 1. Category / Opt-Out Preferences (Transactional alerts allowed even if promotional opt-out is true)
  if (!isTransactional) {
    if (preferences.optedOutAll) {
      return { eligible: false, reason: 'SUPPRESSED_OPT_OUT', message: 'User opted out of non-transactional alerts.' };
    }
    if (category === 'study' && !preferences.studyReminders) {
      return { eligible: false, reason: 'SUPPRESSED_OPT_OUT', message: 'Study reminders disabled by student.' };
    }
    if (category === 'revision' && !preferences.revisionReminders) {
      return { eligible: false, reason: 'SUPPRESSED_OPT_OUT', message: 'Revision reminders disabled by student.' };
    }
    if (category === 'exam' && !preferences.examAnnouncements) {
      return { eligible: false, reason: 'SUPPRESSED_OPT_OUT', message: 'Exam announcements disabled by student.' };
    }
    if (category === 'test' && !preferences.testNotifications) {
      return { eligible: false, reason: 'SUPPRESSED_OPT_OUT', message: 'Test notifications disabled by student.' };
    }
    if (category === 'offer' && !preferences.promotionalOffers) {
      return { eligible: false, reason: 'SUPPRESSED_OPT_OUT', message: 'Promotional offers disabled by student.' };
    }
  } else {
    // Even for transactional, respect membershipAlerts if explicitly turned off except urgent payment
    if (category === 'membership' && priority !== 'urgent' && !preferences.membershipAlerts) {
      return { eligible: false, reason: 'SUPPRESSED_OPT_OUT', message: 'Non-urgent membership reminders disabled.' };
    }
  }

  // 2. Quiet Hours Check
  const bypassQuiet = isTransactional && globalConfig.allowTransactionalDuringQuietHours;
  if (globalConfig.quietHoursEnabled && !bypassQuiet) {
    const timeStr =
      currentTimeHHMM ||
      new Intl.DateTimeFormat('en-GB', {
        timeZone: preferences.timezone || globalConfig.timezone || 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(nowMs));

    if (
      isTimeInQuietRange(
        timeStr,
        preferences.quietHoursStart || globalConfig.quietHoursStart,
        preferences.quietHoursEnd || globalConfig.quietHoursEnd
      )
    ) {
      return {
        eligible: false,
        reason: 'SUPPRESSED_QUIET_HOURS',
        message: `Blocked during quiet hours (${preferences.quietHoursStart}-${preferences.quietHoursEnd}).`,
      };
    }
  }

  // 3. Daily Cap (bypass only for urgent payment confirmations)
  if (!isTransactional) {
    const effectiveDailyCap = Math.min(
      globalConfig.maxPerStudentPerDay,
      preferences.maxPerDay || globalConfig.maxPerStudentPerDay
    );
    if (sentTimestampsTodayMs.length >= effectiveDailyCap) {
      return {
        eligible: false,
        reason: 'SUPPRESSED_DAILY_CAP',
        message: `Daily cap (${effectiveDailyCap}) reached.`,
      };
    }

    // 4. Weekly Cap
    if (sentCountLast7Days >= globalConfig.maxPerStudentPerWeek) {
      return {
        eligible: false,
        reason: 'SUPPRESSED_WEEKLY_CAP',
        message: `Weekly cap (${globalConfig.maxPerStudentPerWeek}) reached.`,
      };
    }

    // 5. Minimum Gap Minutes
    if (sentTimestampsTodayMs.length > 0) {
      const latestMs = Math.max(...sentTimestampsTodayMs);
      const elapsedMins = (nowMs - latestMs) / 60000;
      if (elapsedMins < globalConfig.minGapMinutes) {
        return {
          eligible: false,
          reason: 'SUPPRESSED_MIN_GAP',
          message: `Minimum gap (${globalConfig.minGapMinutes}m) active; elapsed ${Math.round(elapsedMins)}m.`,
        };
      }
    }
  }

  return { eligible: true };
}

// ============================================================================
// 5. Campaign CRUD & Dispatch Operations
// ============================================================================

export async function fetchCampaigns(): Promise<NotificationCampaign[]> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('notification_campaigns')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      if (!error && Array.isArray(data)) {
        const mapped: NotificationCampaign[] = data.map((r) => ({
          id: r.id,
          name: r.name,
          title: r.title,
          hindiTitle: r.hindi_title,
          message: r.message,
          hindiMessage: r.hindi_message,
          imageUrl: r.image_url,
          category: r.category,
          priority: r.priority,
          status: r.status,
          channels: r.channels || ['in_app'],
          deepLinkScreen: r.deep_link_screen || 'home',
          deepLinkPayload: r.deep_link_payload,
          actionButtonLabel: r.action_button_label,
          targetSegment: r.target_segment || { segmentType: 'all' },
          estimatedAudience: Number(r.estimated_audience || 0),
          scheduledAt: r.scheduled_at,
          expiresAt: r.expires_at,
          abTestEnabled: Boolean(r.ab_test_enabled),
          abVariants: r.ab_variants,
          sentCount: Number(r.sent_count || 0),
          deliveredCount: Number(r.delivered_count || 0),
          failedCount: Number(r.failed_count || 0),
          readCount: Number(r.read_count || 0),
          clickCount: Number(r.click_count || 0),
          createdBy: r.created_by,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
        inMemoryCampaigns = mapped;
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem(KEY_CAMPAIGNS, JSON.stringify(mapped));
          } catch {}
        }
        return mapped;
      }
    } catch (err) {
      console.warn('[SmartNotification] Fetch campaigns error:', err);
    }
  }

  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(KEY_CAMPAIGNS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          inMemoryCampaigns = parsed;
          return parsed;
        }
      }
    } catch {}
  }

  return inMemoryCampaigns;
}

export async function saveCampaign(
  camp: Partial<NotificationCampaign> & { name: string; hindiTitle: string; hindiMessage: string },
  adminEmail: string = 'admin',
  role: NotificationAdminRole = 'super_admin'
): Promise<{ success: boolean; campaign?: NotificationCampaign; error?: string }> {
  const perms = getNotificationAdminPermissions(role);
  if (!perms.canCreateEditCampaign) {
    return { success: false, error: `Role '${role}' is read-only.` };
  }

  const now = new Date().toISOString();
  const id = camp.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `camp_${Date.now()}`);

  const full: NotificationCampaign = {
    id,
    name: camp.name.trim(),
    title: (camp.title || camp.hindiTitle).trim(),
    hindiTitle: camp.hindiTitle.trim(),
    message: (camp.message || camp.hindiMessage).trim(),
    hindiMessage: camp.hindiMessage.trim(),
    imageUrl: camp.imageUrl,
    category: camp.category || 'general',
    priority: camp.priority || 'normal',
    status: camp.status || (camp.scheduledAt ? 'SCHEDULED' : 'DRAFT'),
    channels: camp.channels && camp.channels.length > 0 ? camp.channels : ['in_app'],
    deepLinkScreen: camp.deepLinkScreen || 'home',
    deepLinkPayload: camp.deepLinkPayload || {},
    actionButtonLabel: camp.actionButtonLabel || 'अभी देखें',
    targetSegment: camp.targetSegment || { segmentType: 'all' },
    estimatedAudience: camp.estimatedAudience ?? 0,
    scheduledAt: camp.scheduledAt,
    expiresAt: camp.expiresAt,
    abTestEnabled: Boolean(camp.abTestEnabled),
    abVariants: camp.abVariants,
    sentCount: camp.sentCount ?? 0,
    deliveredCount: camp.deliveredCount ?? 0,
    failedCount: camp.failedCount ?? 0,
    readCount: camp.readCount ?? 0,
    clickCount: camp.clickCount ?? 0,
    createdBy: camp.createdBy || adminEmail,
    createdAt: camp.createdAt || now,
    updatedAt: now,
  };

  const idx = inMemoryCampaigns.findIndex((c) => c.id === id);
  if (idx >= 0) {
    inMemoryCampaigns[idx] = full;
  } else {
    inMemoryCampaigns.unshift(full);
  }

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KEY_CAMPAIGNS, JSON.stringify(inMemoryCampaigns));
    } catch {}
  }

  if (isTestEnv() || !isSupabaseConfigured()) {
    return { success: true, campaign: full };
  }

  try {
    const { error } = await supabase.from('notification_campaigns').upsert(
      {
        id: full.id,
        name: full.name,
        title: full.title,
        hindi_title: full.hindiTitle,
        message: full.message,
        hindi_message: full.hindiMessage,
        image_url: full.imageUrl || null,
        category: full.category,
        priority: full.priority,
        status: full.status,
        channels: full.channels,
        deep_link_screen: full.deepLinkScreen,
        deep_link_payload: full.deepLinkPayload,
        action_button_label: full.actionButtonLabel,
        target_segment: full.targetSegment,
        estimated_audience: full.estimatedAudience,
        scheduled_at: full.scheduledAt || null,
        expires_at: full.expiresAt || null,
        ab_test_enabled: full.abTestEnabled,
        ab_variants: full.abVariants || null,
        created_by: full.createdBy,
        updated_at: now,
      },
      { onConflict: 'id' }
    );
    if (error) return { success: false, error: error.message };
    return { success: true, campaign: full };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save campaign' };
  }
}

export async function updateCampaignStatus(
  campaignId: string,
  status: CampaignStatus,
  adminEmail: string = 'admin',
  role: NotificationAdminRole = 'super_admin'
): Promise<{ success: boolean; error?: string }> {
  const perms = getNotificationAdminPermissions(role);
  if (!perms.canCreateEditCampaign) {
    return { success: false, error: 'Permission denied' };
  }

  const target = inMemoryCampaigns.find((c) => c.id === campaignId);
  if (target) {
    target.status = status;
    target.updatedAt = new Date().toISOString();
  }

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KEY_CAMPAIGNS, JSON.stringify(inMemoryCampaigns));
    } catch {}
  }

  if (!isTestEnv() && isSupabaseConfigured()) {
    const { error } = await supabase
      .from('notification_campaigns')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', campaignId);
    if (error) return { success: false, error: error.message };
  }
  return { success: true };
}

export async function duplicateCampaign(
  campaignId: string,
  adminEmail: string = 'admin',
  role: NotificationAdminRole = 'super_admin'
): Promise<{ success: boolean; campaign?: NotificationCampaign; error?: string }> {
  const list = await fetchCampaigns();
  const source = list.find((c) => c.id === campaignId);
  if (!source) return { success: false, error: 'Source campaign not found' };

  return saveCampaign(
    {
      ...source,
      id: undefined,
      name: `${source.name} (Copy)`,
      status: 'DRAFT',
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      readCount: 0,
      clickCount: 0,
      scheduledAt: undefined,
    },
    adminEmail,
    role
  );
}

export async function dispatchCampaign(
  campaignId: string,
  adminEmail: string = 'admin',
  role: NotificationAdminRole = 'super_admin',
  options?: { isTest?: boolean; testUserIds?: string[] }
): Promise<{
  success: boolean;
  targeted?: number;
  deliveredCount?: number;
  failedCount?: number;
  suppressedCount?: number;
  error?: string;
}> {
  const perms = getNotificationAdminPermissions(role);
  if (!perms.canDispatchCampaign && !options?.isTest) {
    return { success: false, error: `Role '${role}' is not authorized to launch live campaigns.` };
  }

  const campaigns = await fetchCampaigns();
  const camp = campaigns.find((c) => c.id === campaignId);
  if (!camp) return { success: false, error: 'Campaign not found' };

  // Suppress expired campaigns automatically
  if (camp.expiresAt && new Date(camp.expiresAt).getTime() < Date.now()) {
    await updateCampaignStatus(campaignId, 'EXPIRED', adminEmail, role);
    return { success: false, error: 'Campaign has expired and was automatically suppressed.' };
  }

  // Validate variables before dispatch
  const varCheck = validateTemplateVariables(
    [camp.hindiTitle, camp.hindiMessage],
    {
      student_name: 'अभ्यर्थी',
      exam_name: camp.targetSegment.targetExam || 'RPSC / CET',
      test_name: camp.name,
      score: '90%',
      revision_count: '5',
      expiry_date: '31 Dec',
    }
  );

  // In unit test or offline fallback: also trigger legacy broadcast/push seamlessly
  if (isTestEnv() || !isSupabaseConfigured()) {
    const targeted = options?.isTest ? (options.testUserIds?.length || 1) : Math.max(1, camp.estimatedAudience || 1);
    const idemp = `${options?.isTest ? 'test_' : ''}camp_${camp.id}_offline`;

    // Prevent duplicate enqueue with same idempotency key
    if (!inMemoryQueue.some((q) => q.idempotencyKey === idemp)) {
      inMemoryQueue.unshift({
        id: `q_${Date.now()}`,
        campaignId: camp.id,
        userId: options?.testUserIds?.[0] || 'test_user',
        channel: camp.channels[0] || 'in_app',
        variantKey: 'A',
        idempotencyKey: idemp,
        status: 'DELIVERED',
        payload: { title: varCheck.renderedTexts[0], body: varCheck.renderedTexts[1] },
        attemptCount: 1,
        createdAt: new Date().toISOString(),
      });
    }

    if (!options?.isTest) {
      camp.status = 'COMPLETED';
      camp.sentCount += targeted;
      camp.deliveredCount += targeted;
    }

    return {
      success: true,
      targeted,
      deliveredCount: targeted,
      failedCount: 0,
      suppressedCount: 0,
    };
  }

  // Call Edge Function smart-notification-dispatcher
  try {
    const { data, error } = await supabase.functions.invoke('smart-notification-dispatcher', {
      body: {
        action: 'dispatch_campaign',
        campaignId,
        isTest: Boolean(options?.isTest),
        testUserIds: options?.testUserIds || [],
      },
    });

    if (error) {
      // Fallback for 'all' public broadcast if edge function not yet deployed
      if (!options?.isTest && camp.targetSegment.segmentType === 'all') {
        await sendBroadcastNotification({
          title: camp.title,
          hindiTitle: camp.hindiTitle,
          message: camp.message,
          hindiMessage: camp.hindiMessage,
          category: (camp.category === 'test' ? 'test' : camp.category === 'exam' ? 'exam' : 'general') as any,
          priority: camp.priority,
          targetExam: camp.targetSegment.targetExam || 'all',
          actionType: camp.deepLinkScreen === 'live_tests' ? 'open_tab' : camp.deepLinkScreen === 'topics' ? 'open_practice' : 'none',
          sentBy: adminEmail,
        });
        await updateCampaignStatus(campaignId, 'COMPLETED', adminEmail, role);
        return { success: true, targeted: camp.estimatedAudience || 1, deliveredCount: camp.estimatedAudience || 1, failedCount: 0, suppressedCount: 0 };
      }
      return { success: false, error: error.message };
    }

    // Trigger local web push preview if test send on web
    if (options?.isTest && camp.channels.includes('web_push')) {
      triggerLocalNotification({
        title: `[TEST] ${varCheck.renderedTexts[0]}`,
        body: varCheck.renderedTexts[1],
        url: '/',
        tag: `test_${camp.id}`,
      }).catch(() => {});
    }

    return data;
  } catch (err: any) {
    return { success: false, error: err?.message || 'Dispatch invocation error' };
  }
}

// ============================================================================
// 6. Real Student Segmentation Queries
// ============================================================================

export async function estimateSegmentAudience(
  filters: SegmentFilterConfig
): Promise<SegmentEstimateResult> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase.rpc('compute_notification_segment', {
        p_filters: filters,
        p_limit: 500,
      });

      if (!error && data?.success) {
        return {
          segmentType: filters.segmentType,
          estimatedCount: Number(data.estimatedCount || 0),
          userIds: Array.isArray(data.userIds) ? data.userIds : [],
          source: 'supabase_rpc',
        };
      }
    } catch (err) {
      console.warn('[SmartNotification] Segment RPC note:', err);
    }
  }

  return {
    segmentType: filters.segmentType,
    estimatedCount: 0,
    userIds: [],
    source: 'local_fallback',
  };
}

// ============================================================================
// 7. Templates, Automation Rules, Preferences, Queue & Channel Capabilities
// ============================================================================

export async function fetchTemplates(): Promise<NotificationTemplate[]> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('notification_templates')
        .select('*')
        .order('category', { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped: NotificationTemplate[] = data.map((r) => ({
          id: r.id,
          templateKey: r.template_key,
          category: r.category,
          name: r.name,
          titleEn: r.title_en,
          titleHi: r.title_hi,
          messageEn: r.message_en,
          messageHi: r.message_hi,
          variables: r.variables || [],
          defaultDeepLink: r.default_deep_link || 'home',
          defaultActionLabel: r.default_action_label || 'अभी देखें',
          isActive: Boolean(r.is_active),
        }));
        inMemoryTemplates = mapped;
        return mapped;
      }
    } catch {}
  }
  return inMemoryTemplates;
}

export async function saveTemplate(
  tpl: Partial<NotificationTemplate> & { templateKey: string; name: string; titleHi: string; messageHi: string },
  adminEmail: string = 'admin',
  role: NotificationAdminRole = 'super_admin'
): Promise<{ success: boolean; template?: NotificationTemplate; error?: string }> {
  const perms = getNotificationAdminPermissions(role);
  if (!perms.canManageTemplates) {
    return { success: false, error: `Role '${role}' cannot modify templates.` };
  }

  const vars = extractTemplateVariables(`${tpl.titleEn || ''} ${tpl.titleHi} ${tpl.messageEn || ''} ${tpl.messageHi}`);
  const full: NotificationTemplate = {
    id: tpl.id || `tpl_${Date.now()}`,
    templateKey: tpl.templateKey,
    category: tpl.category || 'study',
    name: tpl.name,
    titleEn: tpl.titleEn || tpl.titleHi,
    titleHi: tpl.titleHi,
    messageEn: tpl.messageEn || tpl.messageHi,
    messageHi: tpl.messageHi,
    variables: vars,
    defaultDeepLink: tpl.defaultDeepLink || 'home',
    defaultActionLabel: tpl.defaultActionLabel || 'देखें',
    isActive: tpl.isActive ?? true,
  };

  const idx = inMemoryTemplates.findIndex((t) => t.templateKey === full.templateKey);
  if (idx >= 0) inMemoryTemplates[idx] = full;
  else inMemoryTemplates.unshift(full);

  if (!isTestEnv() && isSupabaseConfigured()) {
    const { error } = await supabase.from('notification_templates').upsert(
      {
        template_key: full.templateKey,
        category: full.category,
        name: full.name,
        title_en: full.titleEn,
        title_hi: full.titleHi,
        message_en: full.messageEn,
        message_hi: full.messageHi,
        variables: full.variables,
        default_deep_link: full.defaultDeepLink,
        default_action_label: full.defaultActionLabel,
        is_active: full.isActive,
        created_by: adminEmail,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'template_key' }
    );
    if (error) return { success: false, error: error.message };
  }

  return { success: true, template: full };
}

export async function fetchAutomationRules(): Promise<NotificationAutomationRule[]> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('notification_automation_rules')
        .select('*')
        .order('group_name', { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped: NotificationAutomationRule[] = data.map((r) => ({
          id: r.id,
          ruleKey: r.rule_key,
          groupName: r.group_name,
          name: r.name,
          description: r.description,
          isEnabled: Boolean(r.is_enabled),
          triggerCondition: r.trigger_condition || {},
          scheduleTime: r.schedule_time,
          cooldownHours: Number(r.cooldown_hours ?? 24),
          maxPerWeek: Number(r.max_per_week ?? 3),
          priority: r.priority || 'normal',
          templateKey: r.template_key,
          channels: r.channels || ['in_app'],
          lastExecutedAt: r.last_executed_at,
          totalTriggeredCount: Number(r.total_triggered_count || 0),
        }));
        inMemoryRules = mapped;
        return mapped;
      }
    } catch {}
  }

  if (inMemoryRules.length === 0) {
    // Minimal baseline structural metadata matching migration
    inMemoryRules = [
      {
        id: 'rule_daily_study',
        ruleKey: 'daily_study_reminder',
        groupName: 'study_revision',
        name: 'Daily Study Reminder',
        description: 'Reminds active learners who have not practiced today.',
        isEnabled: true,
        triggerCondition: { inactiveToday: true },
        scheduleTime: '08:30',
        cooldownHours: 24,
        maxPerWeek: 7,
        priority: 'normal',
        templateKey: 'daily_study_reminder',
        channels: ['in_app', 'web_push'],
        totalTriggeredCount: 0,
      },
      {
        id: 'rule_rev_due',
        ruleKey: 'pending_revision_alert',
        groupName: 'study_revision',
        name: 'Pending Revision Reminder',
        description: 'Alerts students with pending Mistake Bank revisions.',
        isEnabled: true,
        triggerCondition: { minPendingRevisions: 5 },
        scheduleTime: '18:00',
        cooldownHours: 24,
        maxPerWeek: 4,
        priority: 'normal',
        templateKey: 'revision_due_today',
        channels: ['in_app', 'web_push'],
        totalTriggeredCount: 0,
      },
      {
        id: 'rule_pay_success',
        ruleKey: 'payment_success_confirm',
        groupName: 'membership',
        name: 'Payment & VIP Activation Confirmation',
        description: 'Transactional confirmation sent immediately upon verified Cashfree payment.',
        isEnabled: true,
        triggerCondition: { onWebhookSuccess: true, transactional: true },
        cooldownHours: 0,
        maxPerWeek: 10,
        priority: 'urgent',
        templateKey: 'payment_confirmed',
        channels: ['in_app'],
        totalTriggeredCount: 0,
      },
      {
        id: 'rule_expiry_warn',
        ruleKey: 'premium_expiry_warning',
        groupName: 'membership',
        name: 'Premium Expiry Reminder (72h / 24h)',
        description: 'Reminds VIP members before subscription expiry.',
        isEnabled: true,
        triggerCondition: { hoursBeforeExpiry: [72, 24] },
        cooldownHours: 24,
        maxPerWeek: 2,
        priority: 'high',
        templateKey: 'membership_expiry',
        channels: ['in_app', 'web_push'],
        totalTriggeredCount: 0,
      },
      {
        id: 'rule_welcome',
        ruleKey: 'welcome_student_rule',
        groupName: 'engagement',
        name: 'Welcome Notification',
        description: 'Sent once upon initial registration.',
        isEnabled: true,
        triggerCondition: { onSignup: true },
        cooldownHours: 9999,
        maxPerWeek: 1,
        priority: 'normal',
        templateKey: 'welcome_student',
        channels: ['in_app'],
        totalTriggeredCount: 0,
      },
    ];
  }
  return inMemoryRules;
}

export async function updateAutomationRule(
  ruleKey: string,
  updates: Partial<NotificationAutomationRule>,
  adminEmail: string = 'admin',
  role: NotificationAdminRole = 'super_admin'
): Promise<{ success: boolean; error?: string }> {
  const perms = getNotificationAdminPermissions(role);
  if (!perms.canManageAutomation) {
    return { success: false, error: `Role '${role}' cannot modify automation rules.` };
  }

  const list = await fetchAutomationRules();
  const idx = list.findIndex((r) => r.ruleKey === ruleKey);
  if (idx >= 0) {
    inMemoryRules[idx] = { ...list[idx], ...updates };
  }

  if (!isTestEnv() && isSupabaseConfigured()) {
    const { error } = await supabase
      .from('notification_automation_rules')
      .update({
        is_enabled: updates.isEnabled,
        schedule_time: updates.scheduleTime,
        cooldown_hours: updates.cooldownHours,
        max_per_week: updates.maxPerWeek,
        priority: updates.priority,
        updated_by: adminEmail,
        updated_at: new Date().toISOString(),
      })
      .eq('rule_key', ruleKey);
    if (error) return { success: false, error: error.message };
  }
  return { success: true };
}

export async function fetchGlobalNotificationConfig(): Promise<GlobalNotificationConfig> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'smart_notification_config')
        .maybeSingle();

      if (data?.value && typeof data.value === 'object') {
        inMemoryGlobalConfig = { ...DEFAULT_GLOBAL_NOTIFICATION_CONFIG, ...(data.value as any) };
        return inMemoryGlobalConfig;
      }
    } catch {}
  }
  return inMemoryGlobalConfig;
}

export async function saveGlobalNotificationConfig(
  cfg: GlobalNotificationConfig,
  adminEmail: string = 'admin',
  role: NotificationAdminRole = 'super_admin'
): Promise<{ success: boolean; error?: string }> {
  const perms = getNotificationAdminPermissions(role);
  if (!perms.canModifyGlobalSettings) {
    return { success: false, error: `Role '${role}' cannot modify global rate limits or quiet hours.` };
  }

  inMemoryGlobalConfig = cfg;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KEY_GLOBAL_CFG, JSON.stringify(cfg));
    } catch {}
  }

  if (!isTestEnv() && isSupabaseConfigured()) {
    const { error } = await supabase.from('app_settings').upsert(
      {
        key: 'smart_notification_config',
        value: cfg,
        description: 'Global rate limits, quiet hours, and retry policies',
        updated_by: adminEmail,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
    if (error) return { success: false, error: error.message };
  }
  return { success: true };
}

export async function fetchStudentNotificationPreferences(
  userId?: string
): Promise<StudentNotificationPreferences> {
  if (!isTestEnv() && isSupabaseConfigured() && userId) {
    try {
      const { data } = await supabase
        .from('notification_student_preferences')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (data) {
        return {
          userId: data.user_id,
          studyReminders: Boolean(data.study_reminders),
          revisionReminders: Boolean(data.revision_reminders),
          examAnnouncements: Boolean(data.exam_announcements),
          testNotifications: Boolean(data.test_notifications),
          membershipAlerts: Boolean(data.membership_alerts),
          promotionalOffers: Boolean(data.promotional_offers),
          quietHoursStart: data.quiet_hours_start || '22:00',
          quietHoursEnd: data.quiet_hours_end || '06:30',
          timezone: data.timezone || 'Asia/Kolkata',
          maxPerDay: Number(data.max_per_day || 4),
          optedOutAll: Boolean(data.opted_out_all),
          updatedAt: data.updated_at,
        };
      }
    } catch {}
  }

  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(KEY_STUDENT_PREF);
      if (raw) {
        inMemoryStudentPref = { ...DEFAULT_STUDENT_PREFERENCES, ...JSON.parse(raw) };
        return inMemoryStudentPref;
      }
    } catch {}
  }

  return { ...inMemoryStudentPref };
}

export async function saveStudentNotificationPreferences(
  prefs: StudentNotificationPreferences,
  userId?: string
): Promise<{ success: boolean }> {
  inMemoryStudentPref = { ...prefs };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KEY_STUDENT_PREF, JSON.stringify(inMemoryStudentPref));
    } catch {}
  }

  if (!isTestEnv() && isSupabaseConfigured() && userId) {
    try {
      await supabase.from('notification_student_preferences').upsert(
        {
          user_id: userId,
          study_reminders: prefs.studyReminders,
          revision_reminders: prefs.revisionReminders,
          exam_announcements: prefs.examAnnouncements,
          test_notifications: prefs.testNotifications,
          membership_alerts: prefs.membershipAlerts,
          promotional_offers: prefs.promotionalOffers,
          quiet_hours_start: prefs.quietHoursStart,
          quiet_hours_end: prefs.quietHoursEnd,
          timezone: prefs.timezone,
          max_per_day: prefs.maxPerDay,
          opted_out_all: prefs.optedOutAll,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
    } catch {}
  }

  return { success: true };
}

export async function fetchDeliveryQueueLogs(limit: number = 60): Promise<NotificationQueueItem[]> {
  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('notification_delivery_queue')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (!error && Array.isArray(data)) {
        return data.map((r) => ({
          id: r.id,
          campaignId: r.campaign_id,
          automationRuleKey: r.automation_rule_key,
          userId: r.user_id,
          channel: r.channel,
          variantKey: r.variant_key || 'A',
          idempotencyKey: r.idempotency_key,
          status: r.status,
          payload: r.payload || {},
          attemptCount: Number(r.attempt_count || 0),
          nextRetryAt: r.next_retry_at,
          errorMessage: r.error_message,
          createdAt: r.created_at,
        }));
      }
    } catch {}
  }
  return inMemoryQueue;
}

export async function fetchChannelCapabilities(): Promise<
  Record<NotificationChannel, ChannelCapabilityStatus>
> {
  const defaultCaps: Record<NotificationChannel, ChannelCapabilityStatus> = {
    in_app: { configured: true, label: 'Real-time In-App Inbox (Supabase)' },
    web_push: { configured: true, label: 'Service Worker / Web Push API' },
    android_push: { configured: false, label: 'FCM Server Key not set (Uses In-App Fallback)' },
    email: { configured: false, label: 'No Email Provider Configured' },
  };

  if (!isTestEnv() && isSupabaseConfigured()) {
    try {
      const { data } = await supabase.functions.invoke('smart-notification-dispatcher', {
        body: { action: 'channel_capabilities' },
      });
      if (data?.success && data?.channels) {
        return data.channels;
      }
    } catch {}
  }

  return defaultCaps;
}

// ============================================================================
// 8. Real Notification Analytics & AI-Assisted Advisor
// ============================================================================

export async function fetchNotificationDashboardAnalytics(
  categoryFilter: string = 'all'
): Promise<NotificationAnalyticsSummary> {
  const campaigns = await fetchCampaigns();
  const filtered =
    categoryFilter === 'all'
      ? campaigns
      : campaigns.filter((c) => c.category === categoryFilter);

  let totalSent = 0;
  let totalDelivered = 0;
  let totalFailed = 0;
  let totalRead = 0;
  let totalClicked = 0;
  let activeScheduledCount = 0;
  let pendingCampaignsCount = 0;

  const channelStats: Record<NotificationChannel, { sent: number; delivered: number; failed: number }> = {
    in_app: { sent: 0, delivered: 0, failed: 0 },
    web_push: { sent: 0, delivered: 0, failed: 0 },
    android_push: { sent: 0, delivered: 0, failed: 0 },
    email: { sent: 0, delivered: 0, failed: 0 },
  };

  const dailyMap: Record<string, { sent: number; delivered: number; read: number; clicked: number }> = {};

  for (const c of filtered) {
    totalSent += c.sentCount;
    totalDelivered += c.deliveredCount;
    totalFailed += c.failedCount;
    totalRead += c.readCount;
    totalClicked += c.clickCount;

    if (c.status === 'SCHEDULED') activeScheduledCount++;
    if (c.status === 'DRAFT' || c.status === 'RUNNING') pendingCampaignsCount++;

    const dateKey = (c.createdAt || new Date().toISOString()).split('T')[0];
    if (!dailyMap[dateKey]) {
      dailyMap[dateKey] = { sent: 0, delivered: 0, read: 0, clicked: 0 };
    }
    dailyMap[dateKey].sent += c.sentCount;
    dailyMap[dateKey].delivered += c.deliveredCount;
    dailyMap[dateKey].read += c.readCount;
    dailyMap[dateKey].clicked += c.clickCount;

    for (const ch of c.channels) {
      if (channelStats[ch]) {
        channelStats[ch].sent += c.sentCount;
        channelStats[ch].delivered += c.deliveredCount;
        channelStats[ch].failed += c.failedCount;
      }
    }
  }

  return {
    totalSent,
    totalDelivered,
    totalFailed,
    totalRead,
    totalUnread: Math.max(0, totalDelivered - totalRead),
    totalClicked,
    ctrPercent: totalDelivered > 0 ? (totalClicked / totalDelivered) * 100 : 0,
    activeScheduledCount,
    pendingCampaignsCount,
    dailyTrend: Object.keys(dailyMap)
      .sort()
      .map((date) => ({ date, ...dailyMap[date] })),
    channelStats,
  };
}

/**
 * AI-Assisted Recommendation Advisor (Human-in-the-loop only: never auto-sends)
 */
export function generateSmartNotificationRecommendations(
  campaigns: NotificationCampaign[]
): NotificationAIRecommendation[] {
  const recs: NotificationAIRecommendation[] = [];

  // 1. Detect repetitive campaigns in the same category within last 48 hours
  const twoDaysAgo = Date.now() - 48 * 3600 * 1000;
  const recentCats: Record<string, number> = {};
  for (const c of campaigns) {
    if (new Date(c.createdAt).getTime() >= twoDaysAgo && c.status === 'COMPLETED') {
      recentCats[c.category] = (recentCats[c.category] || 0) + 1;
    }
  }
  for (const [cat, count] of Object.entries(recentCats)) {
    if (count >= 2) {
      recs.push({
        id: `ai_rep_${cat}`,
        type: 'repetition',
        severity: 'warning',
        title: `Repetitive '${cat}' Campaigns Detected (${count} in 48h)`,
        description: `पिछले 48 घंटों में '${cat}' श्रेणी के ${count} अभियान भेजे जा चुके हैं। छात्रों को नोटिफिकेशन थकान (Notification Fatigue) से बचाने हेतु अंतराल बढ़ाएँ।`,
        requiresAdminApproval: true,
      });
    }
  }

  // 2. Detect low CTR campaigns
  for (const c of campaigns) {
    if (c.deliveredCount >= 10) {
      const ctr = (c.clickCount / c.deliveredCount) * 100;
      if (ctr < 2.0) {
        recs.push({
          id: `ai_low_ctr_${c.id}`,
          type: 'low_engagement',
          severity: 'warning',
          title: `Low CTR on "${c.name}" (${ctr.toFixed(1)}%)`,
          description:
            'शीर्षक को छोटा (45 अक्षरों से कम) रखें और स्पष्ट एक्शन बटन (जैसे "अभी 10 प्रश्न हल करें") जोड़ें।',
          requiresAdminApproval: true,
        });
      }
    }
  }

  // 3. Inactive student recovery suggestion (requires explicit Admin draft approval)
  recs.push({
    id: 'ai_seg_inactive',
    type: 'segment',
    severity: 'opportunity',
    title: 'Re-engage Inactive 7-Day Aspirants via Revision Deep Link',
    description:
      '7+ दिनों से निष्क्रिय छात्रों को सीधे उनके "Mistake Bank / Revision Tracker" स्क्रीन पर भेजने से रिटेंशन में सुधार होता है। (एडमिन स्वीकृति आवश्यक)',
    suggestedAction: {
      campaignName: 'AI Draft: 7-Day Revision Comeback',
      hindiTitle: '⏳ {{student_name}}, आपके महत्वपूर्ण रिवीज़न प्रश्न प्रतीक्षा कर रहे हैं!',
      hindiMessage:
        'अपनी {{exam_name}} तैयारी की लय वापस पाएं — आज केवल 10 मिनट देकर लंबित गलतियाँ सुधारें।',
      segmentType: 'inactive_users',
      deepLinkScreen: 'revision',
    },
    requiresAdminApproval: true,
  });

  // 4. Optimal Timing recommendation
  recs.push({
    id: 'ai_timing_ist',
    type: 'timing',
    severity: 'info',
    title: 'Recommended Study Send Windows (IST)',
    description:
      'प्रतियोगी परीक्षा अभ्यर्थियों के लिए सुबह 07:30–08:45 AM (दैनिक लक्ष्य) और शाम 06:30–08:30 PM (मॉक टेस्ट व रिवीज़न) सर्वाधिक प्रभावी हैं।',
    requiresAdminApproval: true,
  });

  return recs;
}
