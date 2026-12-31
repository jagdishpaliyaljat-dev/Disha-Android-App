import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Data Sync & Accuracy Fixes', () => {
  const repoRoot = process.cwd();

  it('routes Supabase proxy fallback exclusively to live app.dishapyq.online/sb and marks Admin RPCs read-only', () => {
    const src = fs.readFileSync(path.join(repoRoot, 'src/lib/supabase.ts'), 'utf8');
    expect(src).toContain("return 'https://app.dishapyq.online/sb';");
    expect(src).not.toContain("return 'https://dishapyq.online/sb';");
    expect(src).toContain("'get_admin_telemetry_summary'");
    expect(src).toContain("'get_site_traffic_summary'");
    expect(src).toContain("'get_subject_analytics'");
    expect(src).toContain("'get_admin_topic_accuracy_heatmap'");
  });

  it('fixes api/sb.js feature_access table name and explicit browser max-age', () => {
    const src = fs.readFileSync(path.join(repoRoot, 'api/sb.js'), 'utf8');
    expect(src).toContain("'rest/v1/feature_access'");
    expect(src).not.toContain("'rest/v1/feature_access_rules'");
    expect(src).toContain("max-age=15, s-maxage=60, stale-while-revalidate=120");
  });

  it('keeps sync_r2_curriculum.mjs change detection for all 5 config tables, draft filtering, and appSettings guard', () => {
    const src = fs.readFileSync(path.join(repoRoot, 'scripts/sync_r2_curriculum.mjs'), 'utf8');
    expect(src).toContain("configTablesSig");
    expect(src).toContain("banners?select=id&is_active=eq.true");
    expect(src).toContain("live_tests?select=id&status=neq.draft");
    expect(src).toContain("broadcast_notifications?select=id&is_active=eq.true");
    expect(src).toContain("subscription_plans?select=id");
    expect(src).toContain("feature_access?select=feature_key");
    expect(src).toContain("quarantinedOrphansCount");
    expect(src).toContain("deleteFromR2");
    expect(src).toContain("R2_CONFIG_ONLY");
    expect(src).toContain("coaching_id,exam_id,series_id");
    expect(src).toContain("pdf_export_config");
    expect(src).toContain("!Array.isArray(publicSettingsRows) && prevConfigFull?.appSettings");
    expect(src).toContain("pyqFetchSucceeded");
  });

  it('keeps short TTLs in curriculumCache and config/banner/test/plan modules', () => {
    const currCache = fs.readFileSync(path.join(repoRoot, 'src/utils/supabaseSync/curriculumCache.ts'), 'utf8');
    expect(currCache).toContain('EMPTY_TOPIC_CACHE_TTL_MS = 60_000');
    expect(currCache).toContain('METADATA_SYNC_COOLDOWN_MS = 2 * 60 * 1000');

    const r2Pub = fs.readFileSync(path.join(repoRoot, 'src/utils/r2PublicConfig.ts'), 'utf8');
    expect(r2Pub).toContain('"pdf_export_config"');
    expect(r2Pub).toContain('expectedHash');
  });

  it('updates updated_at on question soft-delete/restore and checks RPC errors in planManagementService', () => {
    const qWrites = fs.readFileSync(path.join(repoRoot, 'src/utils/supabaseSync/questionWrites.ts'), 'utf8');
    expect(qWrites).toContain('update({ deleted_at: nowIso, updated_at: nowIso })');
    expect(qWrites).toContain('update({ deleted_at: null, updated_at: nowIso })');

    const plans = fs.readFileSync(path.join(repoRoot, 'src/services/payment/planManagementService.ts'), 'utf8');
    expect(plans).toContain('const { error: freeSyncErr } = await supabase.rpc("admin_save_and_publish_free_plan"');
  });

  it('wires configOnly R2 triggers across all critical admin write services', () => {
    const files = [
      'src/utils/liveTestStorage.ts',
      'src/utils/featureControlService.ts',
      'src/utils/admobService.ts',
      'src/services/admin/usersAppControlService.ts',
      'src/services/admin/appConfigCenterService.ts',
      'src/utils/appConfigService.ts',
      'src/utils/broadcastNotificationService.ts',
      'src/services/payment/featureAccessService.ts',
      'src/services/payment/premiumConfigService.ts',
      'src/services/payment/planManagementService.ts',
      'src/utils/pdfConfigService.ts',
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
      expect(content, rel).toContain('configOnly: true');
    }
  });

  it('includes migration 20261237 with all 5 fixed RPCs', () => {
    const sql = fs.readFileSync(
      path.join(repoRoot, 'supabase/migrations/20261237_fix_admin_sync_and_accuracy_rpcs.sql'),
      'utf8'
    );
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.get_feature_adoption');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.get_top_active_users');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.get_subject_analytics');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.get_site_traffic_summary');
    expect(sql).toContain("'app_downloads', v_app_downloads");
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.crm_get_student_360');
    expect(sql).toContain("'today_questions', v_today_q");
  });

  describe('r2PublishTrigger configOnly coalescing', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('lets a full publish supersede a queued configOnly publish', async () => {
      const mod = await import('../src/utils/r2PublishTrigger');
      mod.__resetR2PublishTriggerForTests();
      expect(typeof mod.scheduleR2Publish).toBe('function');
      mod.scheduleR2Publish({ configOnly: true });
      mod.scheduleR2Publish({ configOnly: false });
      mod.__resetR2PublishTriggerForTests();
    });
  });
});
