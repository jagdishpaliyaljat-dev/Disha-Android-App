import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { formatFriendlyAIError } from '../src/utils/aiTutorService';

const REPO_ROOT = path.resolve(__dirname, '..');

describe('Disha AI Android 10 Compatibility & Error UI Hygiene', () => {
  it('installs Chrome 74 (Android 10) ES2020-ES2023 runtime polyfills from index.html without errors', async () => {
    const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
    const match = html.match(/\/\* Android 10 \(Chromium 74\) WebView[\s\S]*?<\/script>/);
    expect(match).not.toBeNull();
    const scriptBody = match![0].replace(/<\/script>\s*$/, '');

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
    expect(res.isApiKeyIssue).toBe(true);
    expect(res.message).toMatch(/Please sign in/i);
    expect(res.message).not.toMatch(/[\u0900-\u097F]/);

    const noKey = formatFriendlyAIError(new Error('NO_API_KEY'));
    expect(noKey.isApiKeyIssue).toBe(true);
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
  });
});
