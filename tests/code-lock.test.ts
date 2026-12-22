import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  LIVING_FILES,
  MANIFEST_FILENAME,
  initLock,
  installPreCommitHook,
  listGroups,
  loadManifest,
  lockGroup,
  sealFiles,
  verifyLock,
} from '../scripts/code_lock.mjs';
import { assignAllLockGroups, classifyFile } from '../scripts/assign_lock_groups.mjs';

const REPO_ROOT = path.resolve(__dirname, '..');
const tempDirs: string[] = [];

function makeTempRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'disha-code-lock-'));
  tempDirs.push(dir);

  execFileSync('git', ['init'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@dishapyq.online'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Disha Test'], { cwd: dir, stdio: 'ignore' });

  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'test-app', version: '1.0.165' }, null, 2));
  fs.writeFileSync(path.join(dir, 'src/lockedA.ts'), 'export const a = 1;\n');
  fs.writeFileSync(path.join(dir, 'src/lockedB.ts'), 'export const b = 2;\n');
  fs.writeFileSync(path.join(dir, 'STATE.md'), '# STATE\n');

  execFileSync('git', ['add', '.'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'init baseline'], { cwd: dir, stdio: 'ignore' });
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Disha Codebase Lock & Integrity Guard', () => {
  it('repo manifest exists, locks core production files, and passes verifyLock', () => {
    const manifest = loadManifest(REPO_ROOT, false);
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.version).toBe(pkg.version);
    expect(manifest.baselineCommit).toMatch(/^[0-9a-f]{40}$/);

    for (const criticalFile of [
      'src/App.tsx',
      'src/components/payment/PremiumUpgradeModal.tsx',
      'src/services/payment/cashfreeService.ts',
      'src/utils/mobileAuthService.ts',
      'android/app/build.gradle',
      'vite.config.ts',
      'package.json',
      'scripts/code_lock.mjs',
    ]) {
      expect(manifest.files[criticalFile]).toMatch(/^[0-9a-f]{64}$/);
    }

    const result = verifyLock({ rootDir: REPO_ROOT });
    expect(result.ok).toBe(true);
    expect(result.modified).toEqual([]);
    expect(result.missing).toEqual([]);
    expect(result.unsealed).toEqual([]);
  });

  it('detects unauthorized modifications and allows only explicitly requested files', () => {
    const repo = makeTempRepo();
    const { fileCount } = initLock({ rootDir: repo });
    expect(fileCount).toBe(3); // package.json, src/lockedA.ts, src/lockedB.ts (STATE.md is living)

    // Clean state passes
    expect(verifyLock({ rootDir: repo }).ok).toBe(true);

    // Living doc STATE.md changes without breaking code lock
    fs.appendFileSync(path.join(repo, 'STATE.md'), '- Updated log\n');
    expect(verifyLock({ rootDir: repo }).ok).toBe(true);

    // Edit lockedA.ts (simulating user-requested feature change)
    fs.writeFileSync(path.join(repo, 'src/lockedA.ts'), 'export const a = 42;\n');
    const failRes = verifyLock({ rootDir: repo });
    expect(failRes.ok).toBe(false);
    expect(failRes.modified).toEqual(['src/lockedA.ts']);

    // Explicitly allowing ONLY src/lockedA.ts passes
    expect(verifyLock({ rootDir: repo, allow: ['src/lockedA.ts'] }).ok).toBe(true);

    // Touching an unrequested file (lockedB.ts) STILL fails even when lockedA.ts is allowed
    fs.writeFileSync(path.join(repo, 'src/lockedB.ts'), 'export const b = 999;\n');
    const partialFail = verifyLock({ rootDir: repo, allow: ['src/lockedA.ts'] });
    expect(partialFail.ok).toBe(false);
    expect(partialFail.modified).toEqual(['src/lockedB.ts']);
  });

  it('detects deleted locked files and unsealed new tracked files', () => {
    const repo = makeTempRepo();
    initLock({ rootDir: repo });

    fs.unlinkSync(path.join(repo, 'src/lockedB.ts'));
    fs.writeFileSync(path.join(repo, 'src/newFile.ts'), 'export const c = 3;\n');
    execFileSync('git', ['add', 'src/newFile.ts'], { cwd: repo, stdio: 'ignore' });

    const res = verifyLock({ rootDir: repo });
    expect(res.ok).toBe(false);
    expect(res.missing).toEqual(['src/lockedB.ts']);
    expect(res.unsealed).toEqual(['src/newFile.ts']);
  });

  it('enforces staged pre-commit verification and supports sealing only approved files', () => {
    const repo = makeTempRepo();
    initLock({ rootDir: repo });
    const hookPath = installPreCommitHook(repo);
    expect(fs.existsSync(hookPath)).toBe(true);

    // Stage an unsealed edit to lockedA.ts -> staged verify fails
    fs.writeFileSync(path.join(repo, 'src/lockedA.ts'), 'export const a = 100;\n');
    execFileSync('git', ['add', 'src/lockedA.ts'], { cwd: repo, stdio: 'ignore' });

    const stagedFail = verifyLock({ rootDir: repo, staged: true });
    expect(stagedFail.ok).toBe(false);
    expect(stagedFail.modified).toEqual(['src/lockedA.ts']);

    // Seal ONLY src/lockedA.ts and stage manifest -> staged verify passes
    const sealed = sealFiles({ rootDir: repo, files: ['src/lockedA.ts'] });
    expect(sealed.updated).toEqual(['src/lockedA.ts']);
    execFileSync('git', ['add', MANIFEST_FILENAME], { cwd: repo, stdio: 'ignore' });

    const stagedPass = verifyLock({ rootDir: repo, staged: true });
    expect(stagedPass.ok).toBe(true);
  });

  it('completely locks the loginSystem group in repo manifest and verifies SHA-256 integrity', () => {
    const manifest = loadManifest(REPO_ROOT, false);
    const loginGroup = manifest.lockedGroups?.loginSystem;
    expect(loginGroup).toBeDefined();
    expect(loginGroup.files).toEqual(
      expect.arrayContaining([
        'src/components/LoginPage.tsx',
        'src/components/GuestLoginPromptModal.tsx',
        'src/utils/mobileAuthService.ts',
        'src/utils/userProfileStorage.ts',
        'src/utils/guestManager.ts',
        'src/lib/supabase.ts',
        'public/auth-callback.html',
        'android/app/src/main/java/com/rajexam/prep/MainActivity.java',
        'android/app/src/main/java/com/rajexam/prep/PasswordVaultPlugin.java',
        'android/app/proguard-rules.pro',
        'android/app/src/main/AndroidManifest.xml',
        'android/app/src/main/res/values/strings.xml',
        'tests/login-native-fallback.test.tsx',
        'tests/mobile-auth-redirect-and-retry.test.ts',
        'tests/login-system.test.ts',
        'tests/mandatory-login-gate.test.ts',
        'tests/phase8-rls-auth-verification.test.ts',
      ])
    );

    const loginVerify = verifyLock({ rootDir: REPO_ROOT, group: 'loginSystem' });
    expect(loginVerify.ok).toBe(true);
    expect(loginVerify.modified).toEqual([]);
    expect(loginVerify.missing).toEqual([]);
    expect(loginVerify.unsealed).toEqual([]);
    expect(loginVerify.lockedGroupViolations).toEqual([]);
  });

  it('completely locks the dishaAiSystem group in repo manifest and verifies SHA-256 integrity', () => {
    const manifest = loadManifest(REPO_ROOT, false);
    const aiGroup = manifest.lockedGroups?.dishaAiSystem;
    expect(aiGroup).toBeDefined();
    expect(aiGroup.files).toEqual(
      expect.arrayContaining([
        'api/ai-proxy.js',
        'src/components/AIMessageRenderer.tsx',
        'src/components/DishaAIIcon.tsx',
        'src/components/DishaAITutorModal.tsx',
        'src/components/FloatingAIAssistant.tsx',
        'src/components/admin/AIApiManagementSection.tsx',
        'src/components/admin/ApiSettingsModal.tsx',
        'src/components/admin/DishaAIDashboard.tsx',
        'src/services/aiWeaknessPrescriptionService.ts',
        'src/utils/aiFormatter.ts',
        'src/utils/aiMultiProviderService.ts',
        'src/utils/aiProviderService.ts',
        'src/utils/aiTutorService.ts',
        'src/utils/aiUsageTracker.ts',
        'supabase/functions/ai-gateway/index.ts',
        'supabase/migrations/20261203_admin_ai_keys_vault.sql',
        'tests/ai-message-renderer.test.tsx',
        'tests/ai-weakness-prescription.test.ts',
        'tests/disha-ai-android10-and-ui.test.tsx',
        'tests/disha-ai-hindi-default.test.ts',
        'tests/mobile-header-and-disha-ai-icon.test.tsx',
      ])
    );

    const aiVerify = verifyLock({ rootDir: REPO_ROOT, group: 'dishaAiSystem' });
    expect(aiVerify.ok).toBe(true);
    expect(aiVerify.modified).toEqual([]);
    expect(aiVerify.missing).toEqual([]);
    expect(aiVerify.unsealed).toEqual([]);
    expect(aiVerify.lockedGroupViolations).toEqual([]);
  });

  it('blocks --allow bypass and sealFiles on frozen lockedGroups unless explicitly unlocked', () => {
    const repo = makeTempRepo();
    initLock({ rootDir: repo });
    lockGroup({
      rootDir: repo,
      group: 'loginSystem',
      files: ['src/lockedA.ts'],
      tag: 'locked-login-test',
    });

    // Simulate unauthorized edit to frozen login file
    fs.writeFileSync(path.join(repo, 'src/lockedA.ts'), 'export const a = 999;\n');

    // Even --allow src/lockedA.ts MUST NOT bypass a lockedGroup
    const bypassAttempt = verifyLock({ rootDir: repo, allow: ['src/lockedA.ts'] });
    expect(bypassAttempt.ok).toBe(false);
    expect(bypassAttempt.modified).toEqual(['src/lockedA.ts']);
    expect(bypassAttempt.lockedGroupViolations).toEqual([
      { file: 'src/lockedA.ts', groups: ['loginSystem'] },
    ]);

    // sealFiles MUST refuse to re-seal without explicit unlockGroup
    expect(() => sealFiles({ rootDir: repo, files: ['src/lockedA.ts'] })).toThrow(/frozen group file/i);
    expect(() => sealFiles({ rootDir: repo, all: true })).toThrow(/frozen group file/i);

    // Explicit unlockGroup allows deliberate authorized update
    const sealed = sealFiles({ rootDir: repo, files: ['src/lockedA.ts'], unlockGroup: 'loginSystem' });
    expect(sealed.updated).toEqual(['src/lockedA.ts']);
    expect(verifyLock({ rootDir: repo, group: 'loginSystem' }).ok).toBe(true);
  });

  it('listGroups returns sorted group metadata with file counts and tags', () => {
    const repo = makeTempRepo();
    initLock({ rootDir: repo });
    lockGroup({ rootDir: repo, group: 'groupB', files: ['src/lockedB.ts'], tag: 'tag-b' });
    lockGroup({ rootDir: repo, group: 'groupA', files: ['src/lockedA.ts', 'package.json'], tag: 'tag-a' });

    const groups = listGroups({ rootDir: repo });
    expect(groups.map((g) => ({ group: g.group, fileCount: g.fileCount, tag: g.tag }))).toEqual([
      { group: 'groupA', fileCount: 2, tag: 'tag-a' },
      { group: 'groupB', fileCount: 1, tag: 'tag-b' },
    ]);
  });

  it('classifyFile maps representative files to feature/subsystem groups and repo has zero ungrouped files', () => {
    expect(classifyFile('src/components/payment/PremiumUpgradeModal.tsx')).toBe('paymentSystem');
    expect(classifyFile('src/services/payment/cashfreeService.ts')).toBe('paymentSystem');
    expect(classifyFile('src/components/battle/BattleLobby.tsx')).toBe('battleSystem');
    expect(classifyFile('src/components/analyzer/WeaknessCard.tsx')).toBe('analyzerSystem');
    expect(classifyFile('src/components/currentAffairs/CurrentAffairsHub.tsx')).toBe('currentAffairsSystem');
    expect(classifyFile('src/components/news/NewsPage.tsx')).toBe('newsArticles');
    expect(classifyFile('src/components/admin/AdminNewsSectionV2.tsx')).toBe('newsArticles');
    expect(classifyFile('seo/articles/test-article.mdx')).toBe('newsArticles');
    expect(classifyFile('src/components/notifications/NotificationBell.tsx')).toBe('notificationsSystem');
    expect(classifyFile('src/features/aiVideoNotes/VideoNotesView.tsx')).toBe('aiVideoNotesSystem');
    expect(classifyFile('src/components/admin/AdminPanel.tsx')).toBe('adminPanelSystem');
    expect(classifyFile('src/components/ads/AdBanner.tsx')).toBe('adsAndMonetization');
    expect(classifyFile('src/utils/admobService.ts')).toBe('adsAndMonetization');
    expect(classifyFile('tests/ad-optimization-system.test.ts')).toBe('adsAndMonetization');
    expect(classifyFile('src/components/seo/SeoMeta.tsx')).toBe('websiteSeo');
    expect(classifyFile('src/utils/seo.ts')).toBe('websiteSeo');
    expect(classifyFile('src/utils/sitemapGenerator.ts')).toBe('websiteSeo');
    expect(classifyFile('src/utils/indexNowService.ts')).toBe('websiteSeo');
    expect(classifyFile('tests/geo-visibility-fixes.test.ts')).toBe('websiteSeo');
    expect(classifyFile('src/hooks/useOnlineStatus.ts')).toBe('coreAppAndQuiz');
    expect(classifyFile('functions/api/health.ts')).toBe('cloudflareBackend');
    expect(classifyFile('supabase/migrations/001_init.sql')).toBe('supabaseBackend');
    expect(classifyFile('android/app/build.gradle')).toBe('androidNative');
    expect(classifyFile('package.json')).toBe('buildAndCi');
    expect(classifyFile('src/App.tsx')).toBe('coreAppAndQuiz');
    expect(classifyFile('scripts/code_lock.mjs')).toBe('scriptsAndAssets');

    const manifest = loadManifest(REPO_ROOT, false);
    expect(manifest.lockedGroups?.loginSystem?.files?.length).toBe(17);
    expect(manifest.lockedGroups?.dishaAiSystem?.files?.length).toBe(21);

    const groupedFiles = new Set<string>();
    const duplicates: string[] = [];
    for (const def of Object.values(manifest.lockedGroups || {})) {
      const list = Array.isArray(def) ? def : def.files || [];
      for (const f of list) {
        expect(LIVING_FILES.has(f)).toBe(false);
        if (groupedFiles.has(f)) duplicates.push(f);
        groupedFiles.add(f);
      }
    }
    expect(duplicates).toEqual([]);

    const ungrouped = Object.keys(manifest.files).filter((f) => !groupedFiles.has(f));
    expect(ungrouped).toEqual([]);
  });

  it('assignAllLockGroups preserves frozen groups, handles dirty re-runs with comma unlockGroup, and throws on missing tracked file', () => {
    const repo = makeTempRepo();
    fs.mkdirSync(path.join(repo, 'src/utils'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'src/utils/seo.ts'), 'export const seo = 1;\n');
    execFileSync('git', ['add', '.'], { cwd: repo, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'add seo'], { cwd: repo, stdio: 'ignore' });

    initLock({ rootDir: repo });
    lockGroup({ rootDir: repo, group: 'loginSystem', files: ['src/lockedA.ts'] });
    lockGroup({ rootDir: repo, group: 'dishaAiSystem', files: ['src/lockedB.ts'] });

    const first = assignAllLockGroups({ rootDir: repo });
    expect(first.loginSystem).toBe(1);
    expect(first.dishaAiSystem).toBe(1);
    expect(first.websiteSeo).toBe(1);
    expect(first.buildAndCi).toBe(1);

    // Re-running after modifying files across two non-preserved groups must succeed
    fs.writeFileSync(path.join(repo, 'src/utils/seo.ts'), 'export const seo = 2;\n');
    fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ name: 'test-app', version: '1.0.166' }, null, 2));
    const rerun = assignAllLockGroups({ rootDir: repo });
    expect(rerun.websiteSeo).toBe(1);
    expect(verifyLock({ rootDir: repo }).ok).toBe(true);

    // Missing tracked file on disk must throw instead of silently dropping
    fs.unlinkSync(path.join(repo, 'src/utils/seo.ts'));
    expect(() => assignAllLockGroups({ rootDir: repo })).toThrow(/missing/i);
  });

  it('CLI status --groups exits 0 when intact and exits 1 when a group has a violation', () => {
    const repo = makeTempRepo();
    initLock({ rootDir: repo });
    lockGroup({ rootDir: repo, group: 'coreAppAndQuiz', files: ['src/lockedA.ts'] });

    const codeLockScript = path.join(REPO_ROOT, 'scripts', 'code_lock.mjs');
    const okOut = execFileSync(process.execPath, [codeLockScript, 'status', '--groups', '--root', repo], {
      encoding: 'utf8',
    });
    expect(okOut).toContain('OK — coreAppAndQuiz');

    fs.writeFileSync(path.join(repo, 'src/lockedA.ts'), 'export const a = 999;\n');
    let exitCode = 0;
    try {
      execFileSync(process.execPath, [codeLockScript, 'status', '--groups', '--root', repo], {
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (err: any) {
      exitCode = err.status;
    }
    expect(exitCode).toBe(1);
  });
});
