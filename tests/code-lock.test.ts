import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MANIFEST_FILENAME,
  initLock,
  installPreCommitHook,
  loadManifest,
  sealFiles,
  verifyLock,
} from '../scripts/code_lock.mjs';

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
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.version).toBe('1.0.165');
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
});
