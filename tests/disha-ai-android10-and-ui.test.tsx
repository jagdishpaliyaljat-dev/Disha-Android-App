import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { formatFriendlyAIError, getActiveAICredentials } from '../src/utils/aiTutorService';

const REPO_ROOT = path.resolve(__dirname, '..');

describe('Disha AI Android 10 Compatibility & Error UI Hygiene', () => {
  it('installs Chrome 74 (Android 10) ES2020-ES2023 runtime polyfills from /boot/chrome74-polyfills.js without errors', async () => {
    const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
    expect(html).toContain('src="/boot/chrome74-polyfills.js"');
    const scriptBody = fs.readFileSync(
      path.join(REPO_ROOT, 'public/boot/chrome74-polyfills.js'),
      'utf8'
    );

    // Build an isolated sandbox simulating Chromium 74 (missing Object.hasOwn, Promise.allSettled, .at, replaceAll)
    const sandbox: any = {
      Object: function FakeObject(v: any) {
        return Object(v);
      },
      Promise: function FakePromise(executor: any) {
        return new Promise(executor);
      },
      Array: function FakeArray(...args: any[]) {
        return new Array(...args);
      },
      String: function FakeString(v: any) {
        return String(v);
      },
      RegExp,
      TypeError,
      Math,
    };
    sandbox.Object.defineProperty = Object.defineProperty;
    sandbox.Object.prototype = Object.prototype;
    sandbox.Array.from = Array.from;
    sandbox.Array.prototype = [];
    sandbox.String.prototype = Object.create(String.prototype);
    delete sandbox.String.prototype.at;
    delete sandbox.String.prototype.replaceAll;
    sandbox.Promise.resolve = (v: any) => Promise.resolve(v);
    sandbox.Promise.all = (arr: any) => Promise.all(arr);

    vm.runInNewContext(scriptBody, sandbox);

    expect(typeof sandbox.Object.hasOwn).toBe('function');
    expect(sandbox.Object.hasOwn({ a: 1 }, 'a')).toBe(true);
    expect(sandbox.Object.hasOwn({ a: 1 }, 'toString')).toBe(false);

    expect(typeof sandbox.Array.prototype.at).toBe('function');
    expect(sandbox.Array.prototype.at.call([10, 20, 30], -1)).toBe(30);
    expect(sandbox.Array.prototype.at.call([10, 20, 30], 99)).toBeUndefined();

    expect(typeof sandbox.String.prototype.at).toBe('function');
    expect(sandbox.String.prototype.at.call('disha', -2)).toBe('h');

    expect(typeof sandbox.String.prototype.replaceAll).toBe('function');
    expect(sandbox.String.prototype.replaceAll.call('a-b-c', '-', '_')).toBe('a_b_c');
    expect(sandbox.String.prototype.replaceAll.call('a1b2', /\d/g, '#')).toBe('a#b#');

    expect(typeof sandbox.Promise.allSettled).toBe('function');
    const settled = await sandbox.Promise.allSettled([
      Promise.resolve('ok'),
      Promise.reject(new Error('fail')),
    ]);
    expect(settled[0]).toEqual({ status: 'fulfilled', value: 'ok' });
    expect(settled[1].status).toBe('rejected');
  });

  it('formats Guest AI authentication errors cleanly in English with Sign In signal', () => {
    const res = formatFriendlyAIError(new Error('Valid signed-in account required for AI chat'));
    expect(res.isAuthIssue).toBe(true);
    expect(res.isApiKeyIssue).toBe(false);
    expect(res.message).toMatch(/Please sign in/i);
    expect(res.message).not.toMatch(/[\u0900-\u097F]/);

    const noKey = formatFriendlyAIError(new Error('NO_API_KEY'));
    expect(noKey.isApiKeyIssue).toBe(false);
    expect(noKey.message).not.toMatch(/[\u0900-\u097F]/);

    const generic = formatFriendlyAIError(new Error('Gateway failure'));
    expect(generic.message).toMatch(/Unable to generate a response/i);
    expect(generic.message).not.toMatch(/[\u0900-\u097F]/);
  });

  it('renders English-only action labels and normalized targetExam inside DishaAITutorModal source', () => {
    const src = fs.readFileSync(
      path.join(REPO_ROOT, 'src/components/DishaAITutorModal.tsx'),
      'utf8'
    );
    expect(src).toContain('Sign In on Profile');
    expect(src).toContain('Rajasthan Competitive Exams');
    expect(src).toContain('View Detailed Report in Analytics');
    expect(src).toContain('Start 15-MCQ Remedial Test');
    expect(src).toContain('Start 15-MCQ Weak Topics Test');
    expect(src).not.toContain('केवल VIP पास धारकों के लिए उपलब्ध है');
    expect(src).not.toContain('आज की मुफ़्त AI डाउट सीमा समाप्त');
    expect(src).not.toContain('एनालिटिक्स में विस्तृत रिपोर्ट देखें');
    expect(src).not.toContain('Add Free Gemini');
    expect(src).not.toContain('AI Settings & Models');
  });

  it('routes AI requests 100% through Admin-managed __SERVER_PROXY__ and removes user API key UI', () => {
    // Even if legacy user localStorage contains a personal key, getActiveAICredentials ignores it completely
    const prevStorage = (globalThis as any).localStorage;
    (globalThis as any).localStorage = {
      getItem: (k: string) =>
        k === 'disha2020_settings_v1'
          ? JSON.stringify({
              aiMode: 'personal_keys',
              useCustomApiKey: true,
              geminiApiKey: 'AIzaUserKeyShouldBeIgnored',
              personalAiKeys: [{ id: '1', provider: 'gemini', apiKey: 'AIzaIgnored', enabled: true }],
            })
          : null,
      setItem: () => {},
      removeItem: () => {},
    };
    try {
      const creds = getActiveAICredentials();
      expect(creds.configured).toBe(true);
      expect(creds.provider).toBe('gemini');
      expect(creds.apiKey).toBe('__SERVER_PROXY__');
    } finally {
      (globalThis as any).localStorage = prevStorage;
    }

    const appSettingsSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/components/AppSettingsModal.tsx'), 'utf8');
    expect(appSettingsSrc).not.toContain('Custom Gemini API Key');
    expect(appSettingsSrc).not.toContain('Paste Gemini API Key');

    const drawerSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/components/StudentNavigationDrawer.tsx'), 'utf8');
    expect(drawerSrc).not.toContain('AI Engine Settings');

    const analyzerSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/components/analyzer/ExamPaperAnalyzerModal.tsx'), 'utf8');
    expect(analyzerSrc).not.toContain('ApiSettingsModal');

    const appSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/App.tsx'), 'utf8');
    expect(appSrc).not.toContain('ApiSettingsModal');

    const apiSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/utils/api.ts'), 'utf8');
    expect(apiSrc).not.toContain('personalAiKeys');
    expect(apiSrc).not.toContain('X-AI-Api-Key');

    const providerSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/utils/aiProviderService.ts'), 'utf8');
    expect(providerSrc).toContain('supabase.auth.getSession()');

    // Admin panel AI management remains intact
    const adminApiSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/components/admin/AIApiManagementSection.tsx'), 'utf8');
    expect(adminApiSrc).toContain('ai-gateway');
  });

  it('optimizes Disha AI latency across modal typewriter flush, gateway thinkingBudget, streaming, and zero-data diagnosis', () => {
    const modalSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/components/DishaAITutorModal.tsx'), 'utf8');
    expect(modalSrc).toContain('streamDone ? remaining');
    expect(modalSrc).toContain('messages.slice(-6)');
    expect(modalSrc).toContain('loadPerformanceStore()');
    expect(modalSrc).toContain('AbortController');

    const gatewaySrc = fs.readFileSync(path.join(REPO_ROOT, 'supabase/functions/ai-gateway/index.ts'), 'utf8');
    expect(gatewaySrc).toContain('thinkingBudget: 0');
    expect(gatewaySrc).toContain('AbortSignal.timeout');
    expect(gatewaySrc).toContain('withSoftTimeout');
    expect(gatewaySrc).toContain('Promise.race');
    expect(gatewaySrc).toContain('text/event-stream');
    expect(gatewaySrc).toContain('advance_ai_round_robin');
    expect(gatewaySrc).toContain('consume_feature_quota');

    const rxSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/services/aiWeaknessPrescriptionService.ts'), 'utf8');
    expect(rxSrc).toContain('diagnosis.totalPracticed > 0');
    expect(rxSrc).toContain('timeoutMs: 10000');

    const adminMgmtSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/components/admin/AIApiManagementSection.tsx'), 'utf8');
    expect(adminMgmtSrc).toContain('"openrouter"');
  });

  it('prevents empty AI Gateway 200 responses and prioritizes faster providers on equal priority', () => {
    const gatewaySrc = fs.readFileSync(path.join(REPO_ROOT, 'supabase/functions/ai-gateway/index.ts'), 'utf8');
    expect(gatewaySrc).toContain('PROVIDER_SPEED_RANK');
    expect(gatewaySrc).toContain('extractOpenAIText');
    expect(gatewaySrc).toContain('!res.ok || data?.error');
    expect(gatewaySrc).toContain('returned an empty response');
    expect(gatewaySrc).toContain('!String(result?.text || "").trim()');
  });

  it('allows Guest / unauthenticated student chat on ai-gateway with IP rate limiting while keeping admin actions protected', () => {
    const gatewaySrc = fs.readFileSync(path.join(REPO_ROOT, 'supabase/functions/ai-gateway/index.ts'), 'utf8');
    expect(gatewaySrc).not.toContain('Valid signed-in account required for AI chat');
    expect(gatewaySrc).toContain('GUEST_CHAT_MAX_REQ');
    expect(gatewaySrc).toContain('guest:${clientIp}');
    expect(gatewaySrc).toContain('const authCheck = await isAuthorizedAdmin(adminClient, req);');
  });
});
