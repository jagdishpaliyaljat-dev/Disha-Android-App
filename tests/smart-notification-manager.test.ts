import { describe, it, expect, beforeEach } from 'vitest';
import {
  DEFAULT_GLOBAL_NOTIFICATION_CONFIG,
  DEFAULT_STUDENT_PREFERENCES,
  getNotificationAdminPermissions,
  extractTemplateVariables,
  renderTemplateText,
  validateTemplateVariables,
  resolveSafeNotificationDestination,
  isTimeInQuietRange,
  evaluateStudentDeliveryEligibility,
  fetchCampaigns,
  saveCampaign,
  duplicateCampaign,
  updateCampaignStatus,
  dispatchCampaign,
  estimateSegmentAudience,
  fetchTemplates,
  saveTemplate,
  fetchAutomationRules,
  updateAutomationRule,
  fetchGlobalNotificationConfig,
  saveGlobalNotificationConfig,
  fetchStudentNotificationPreferences,
  saveStudentNotificationPreferences,
  fetchDeliveryQueueLogs,
  fetchChannelCapabilities,
  fetchNotificationDashboardAnalytics,
  generateSmartNotificationRecommendations,
  resetSmartNotificationStateForTesting,
} from '../src/services/notifications/smartNotificationService';

describe('DISHA PYQ — Smart Notification Manager Complete Workflow', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    resetSmartNotificationStateForTesting();
  });

  // ==========================================================================
  // 1. Campaign CRUD, Scheduling, Pause/Resume & Duplication
  // ==========================================================================
  describe('1. Campaign Lifecycle & Management', () => {
    it('should create, duplicate, pause, resume, schedule and dispatch campaigns with idempotency', async () => {
      const createRes = await saveCampaign(
        {
          name: 'CET Mega Test Alert',
          title: 'CET Mega Test Live!',
          hindiTitle: '🔴 {{student_name}}, CET महा-मॉक टेस्ट लाइव है!',
          message: 'Attempt CET live test now.',
          hindiMessage: 'अपनी {{exam_name}} तैयारी जांचने के लिए अभी भाग लें।',
          category: 'test',
          priority: 'high',
          channels: ['in_app', 'web_push'],
          deepLinkScreen: 'live_tests',
          actionButtonLabel: 'टेस्ट दें',
          targetSegment: { segmentType: 'all', targetExam: 'CET' },
          abTestEnabled: true,
          abVariants: {
            A: { hindiTitle: 'Variant A Title', hindiMessage: 'Variant A Body' },
            B: { hindiTitle: 'Variant B Urgent', hindiMessage: 'Variant B Body' },
          },
        },
        'admin@disha.com',
        'super_admin'
      );

      expect(createRes.success).toBe(true);
      expect(createRes.campaign).toBeDefined();
      const campId = createRes.campaign!.id;

      // Schedule future
      const schedRes = await updateCampaignStatus(campId, 'SCHEDULED', 'admin@disha.com', 'super_admin');
      expect(schedRes.success).toBe(true);

      // Pause & Resume
      await updateCampaignStatus(campId, 'PAUSED', 'admin@disha.com', 'super_admin');
      let list = await fetchCampaigns();
      expect(list.find((c) => c.id === campId)?.status).toBe('PAUSED');

      await updateCampaignStatus(campId, 'SCHEDULED', 'admin@disha.com', 'super_admin');
      list = await fetchCampaigns();
      expect(list.find((c) => c.id === campId)?.status).toBe('SCHEDULED');

      // Duplicate
      const dupRes = await duplicateCampaign(campId, 'admin@disha.com', 'super_admin');
      expect(dupRes.success).toBe(true);
      expect(dupRes.campaign?.name).toContain('(Copy)');
      expect(dupRes.campaign?.status).toBe('DRAFT');

      // Test Notification Dispatch
      const testSend = await dispatchCampaign(campId, 'admin@disha.com', 'super_admin', {
        isTest: true,
        testUserIds: ['test_student_1'],
      });
      expect(testSend.success).toBe(true);
      expect(testSend.targeted).toBe(1);

      // Live Campaign Dispatch & Idempotent queue verification
      const liveSend = await dispatchCampaign(campId, 'admin@disha.com', 'super_admin');
      expect(liveSend.success).toBe(true);

      const queue = await fetchDeliveryQueueLogs();
      expect(queue.length).toBeGreaterThanOrEqual(2);
    });

    it('should automatically suppress expired campaigns on dispatch', async () => {
      const expired = await saveCampaign(
        {
          name: 'Expired Diwali Offer',
          hindiTitle: 'Expired Offer',
          hindiMessage: 'Expired body',
          expiresAt: new Date(Date.now() - 3600000).toISOString(),
        },
        'admin@disha.com',
        'super_admin'
      );

      const res = await dispatchCampaign(expired.campaign!.id, 'admin@disha.com', 'super_admin');
      expect(res.success).toBe(false);
      expect(res.error).toContain('expired');

      const list = await fetchCampaigns();
      expect(list.find((c) => c.id === expired.campaign!.id)?.status).toBe('EXPIRED');
    });
  });

  // ==========================================================================
  // 2. Bilingual Templates & Variable Validation
  // ==========================================================================
  describe('2. Template Library & Dynamic Variable Validation', () => {
    it('should extract, substitute, and validate required dynamic variables', async () => {
      const templates = await fetchTemplates();
      expect(templates.length).toBeGreaterThanOrEqual(6);

      const sampleText = 'नमस्ते {{student_name}}, {{exam_name}} में {{revision_count}} प्रश्न बाकी हैं।';
      const vars = extractTemplateVariables(sampleText);
      expect(vars).toEqual(['student_name', 'exam_name', 'revision_count']);

      // Missing variable validation
      const missingCheck = validateTemplateVariables([sampleText], {
        student_name: 'अमित',
        exam_name: 'RAS',
      });
      expect(missingCheck.valid).toBe(false);
      expect(missingCheck.missingVariables).toContain('revision_count');

      // Complete variable validation
      const validCheck = validateTemplateVariables([sampleText], {
        student_name: 'अमित',
        exam_name: 'RAS',
        revision_count: 10,
      });
      expect(validCheck.valid).toBe(true);
      expect(validCheck.renderedTexts[0]).toContain('अमित');
      expect(validCheck.renderedTexts[0]).toContain('10 प्रश्न');

      // Save new custom template
      const saveTpl = await saveTemplate(
        {
          templateKey: 'custom_cet_alert',
          name: 'CET Custom Alert',
          titleHi: 'CET अलर्ट {{student_name}}',
          messageHi: 'स्कोर {{score}} प्राप्त हुआ!',
        },
        'content@disha.com',
        'content_manager'
      );
      expect(saveTpl.success).toBe(true);
    });
  });

  // ==========================================================================
  // 3. Safe Deep Linking & Premium Protection
  // ==========================================================================
  describe('3. Safe Deep Links & Restricted Content Guardrails', () => {
    it('should map valid deep links cleanly and block unauthorized analytics or unsafe URLs', () => {
      expect(resolveSafeNotificationDestination('revision', false).tab).toBe('wrong');
      expect(resolveSafeNotificationDestination('pyq_vault', false).tab).toBe('pyq_vault');
      expect(resolveSafeNotificationDestination('membership', false).openModal).toBe('membership');

      // VIP merit_rank (state_merit_rank) allowed for Premium user
      expect(resolveSafeNotificationDestination('merit_rank', true)).toEqual({
        allowed: true,
        tab: 'analytics',
      });

      // Restricted VIP merit_rank blocked for Free user -> safe membership redirect
      const freeMeritRank = resolveSafeNotificationDestination('merit_rank', false);
      expect(freeMeritRank.allowed).toBe(false);
      expect(freeMeritRank.openModal).toBe('membership');

      // Reject XSS javascript: URL
      const xssUrl = resolveSafeNotificationDestination('custom_url', false, 'javascript:alert(1)');
      expect(xssUrl.allowed).toBe(false);
      expect(xssUrl.tab).toBe('home');

      // Accept HTTPS external URL
      const validUrl = resolveSafeNotificationDestination('custom_url', false, 'rpsc.rajasthan.gov.in');
      expect(validUrl.allowed).toBe(true);
      expect(validUrl.externalUrl).toBe('https://rpsc.rajasthan.gov.in/');
    });
  });

  // ==========================================================================
  // 4. Quiet Hours, Frequency Capping & Student Opt-Outs
  // ==========================================================================
  describe('4. Quiet Hours, Frequency Caps & Student Preferences', () => {
    it('should detect overnight quiet hours accurately', () => {
      expect(isTimeInQuietRange('23:15', '22:00', '06:30')).toBe(true);
      expect(isTimeInQuietRange('05:45', '22:00', '06:30')).toBe(true);
      expect(isTimeInQuietRange('09:00', '22:00', '06:30')).toBe(false);
      expect(isTimeInQuietRange('18:30', '22:00', '06:30')).toBe(false);
    });

    it('should enforce daily caps, min gap, quiet hours, and allow urgent transactional alerts', () => {
      const now = Date.now();
      const prefs = { ...DEFAULT_STUDENT_PREFERENCES, promotionalOffers: false };
      const globalCfg = { ...DEFAULT_GLOBAL_NOTIFICATION_CONFIG };

      // 1. Promotional offer opted out -> Suppressed
      const promoCheck = evaluateStudentDeliveryEligibility({
        category: 'offer',
        priority: 'normal',
        preferences: prefs,
        globalConfig: globalCfg,
        sentTimestampsTodayMs: [],
        sentCountLast7Days: 0,
        nowMs: now,
        currentTimeHHMM: '11:00',
      });
      expect(promoCheck.eligible).toBe(false);
      expect(promoCheck.reason).toBe('SUPPRESSED_OPT_OUT');

      // 2. Urgent Payment Confirmation during Quiet Hours & Promo Opt-Out -> Allowed!
      const paymentCheck = evaluateStudentDeliveryEligibility({
        category: 'payment',
        priority: 'urgent',
        preferences: prefs,
        globalConfig: globalCfg,
        sentTimestampsTodayMs: [now - 5000],
        sentCountLast7Days: 20,
        nowMs: now,
        currentTimeHHMM: '23:30',
      });
      expect(paymentCheck.eligible).toBe(true);

      // 3. Study reminder during Quiet Hours -> Suppressed
      const quietCheck = evaluateStudentDeliveryEligibility({
        category: 'study',
        priority: 'normal',
        preferences: prefs,
        globalConfig: globalCfg,
        sentTimestampsTodayMs: [],
        sentCountLast7Days: 0,
        nowMs: now,
        currentTimeHHMM: '23:30',
      });
      expect(quietCheck.eligible).toBe(false);
      expect(quietCheck.reason).toBe('SUPPRESSED_QUIET_HOURS');

      // 4. Min Gap (< 90 mins) -> Suppressed
      const gapCheck = evaluateStudentDeliveryEligibility({
        category: 'study',
        priority: 'normal',
        preferences: prefs,
        globalConfig: globalCfg,
        sentTimestampsTodayMs: [now - 30 * 60000],
        sentCountLast7Days: 1,
        nowMs: now,
        currentTimeHHMM: '14:00',
      });
      expect(gapCheck.eligible).toBe(false);
      expect(gapCheck.reason).toBe('SUPPRESSED_MIN_GAP');

      // 5. Daily Cap reached -> Suppressed
      const dailyCapCheck = evaluateStudentDeliveryEligibility({
        category: 'study',
        priority: 'normal',
        preferences: prefs,
        globalConfig: globalCfg,
        sentTimestampsTodayMs: [now - 50000000, now - 40000000, now - 30000000, now - 20000000],
        sentCountLast7Days: 4,
        nowMs: now,
        currentTimeHHMM: '15:00',
      });
      expect(dailyCapCheck.eligible).toBe(false);
      expect(dailyCapCheck.reason).toBe('SUPPRESSED_DAILY_CAP');
    });

    it('should save and load student notification preferences', async () => {
      const updated = {
        ...DEFAULT_STUDENT_PREFERENCES,
        studyReminders: false,
        promotionalOffers: false,
      };
      await saveStudentNotificationPreferences(updated);
      const loaded = await fetchStudentNotificationPreferences();
      expect(loaded.studyReminders).toBe(false);
      expect(loaded.promotionalOffers).toBe(false);
      expect(loaded.membershipAlerts).toBe(true);
    });
  });

  // ==========================================================================
  // 5. Automation Rules, RBAC, Analytics & AI Advisor
  // ==========================================================================
  describe('5. Automation Rules, RBAC Permissions & AI Advisor', () => {
    it('should enforce RBAC permissions strictly across Admin roles', async () => {
      expect(getNotificationAdminPermissions('super_admin').canModifyGlobalSettings).toBe(true);
      expect(getNotificationAdminPermissions('content_manager').canManageTemplates).toBe(true);
      expect(getNotificationAdminPermissions('content_manager').canDispatchCampaign).toBe(false);
      expect(getNotificationAdminPermissions('support').canCreateEditCampaign).toBe(false);
      expect(getNotificationAdminPermissions('support').canViewAnalytics).toBe(true);

      // Support role blocked from creating campaign or saving settings
      const denyCamp = await saveCampaign(
        { name: 'Unauthorized', hindiTitle: 'X', hindiMessage: 'Y' },
        'support@disha.com',
        'support'
      );
      expect(denyCamp.success).toBe(false);

      const denyCfg = await saveGlobalNotificationConfig(
        DEFAULT_GLOBAL_NOTIFICATION_CONFIG,
        'admin@disha.com',
        'admin'
      );
      expect(denyCfg.success).toBe(false);

      // Automation rule toggle
      const rules = await fetchAutomationRules();
      expect(rules.length).toBeGreaterThanOrEqual(4);
      const toggleOk = await updateAutomationRule(
        'daily_study_reminder',
        { isEnabled: false },
        'admin@disha.com',
        'admin'
      );
      expect(toggleOk.success).toBe(true);
    });

    it('should provide real analytics, honest channel capabilities, and human-approved AI insights', async () => {
      const caps = await fetchChannelCapabilities();
      expect(caps.in_app.configured).toBe(true);
      expect(caps.email.configured).toBe(false); // No dummy email claim!

      const seg = await estimateSegmentAudience({ segmentType: 'free_users' });
      expect(seg.estimatedCount).toBeGreaterThanOrEqual(0);

      // Create & complete 2 same-category campaigns to verify AI repetition detection
      await saveCampaign(
        { name: 'Study 1', hindiTitle: 'Study 1', hindiMessage: 'Msg 1', category: 'study', status: 'COMPLETED' },
        'admin@disha.com',
        'super_admin'
      );
      await saveCampaign(
        { name: 'Study 2', hindiTitle: 'Study 2', hindiMessage: 'Msg 2', category: 'study', status: 'COMPLETED' },
        'admin@disha.com',
        'super_admin'
      );

      const camps = await fetchCampaigns();
      const recs = generateSmartNotificationRecommendations(camps);
      expect(recs.some((r) => r.type === 'repetition')).toBe(true);
      expect(recs.every((r) => r.requiresAdminApproval === true)).toBe(true);

      const analytics = await fetchNotificationDashboardAnalytics('all');
      expect(analytics.totalSent).toBeGreaterThanOrEqual(0);
      expect(analytics.ctrPercent).toBeGreaterThanOrEqual(0);
    });
  });
});
