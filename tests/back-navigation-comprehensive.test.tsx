// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import ReactDOM from 'react-dom/client';
import {
  handleHardwareBackAction,
  registerLocalBackHandler,
  hasActiveLocalBackHandler,
  consumeTopLocalBackHandler,
  markIgnoreNextSentinelPop,
  consumeIgnoreNextSentinelPop,
  _resetBackStackForTests,
} from '../src/utils/hardwareBackButton';
import { useBackHandler } from '../src/hooks/useBackHandler';
import { buildCanonicalPath, resolvePathToNavigationState } from '../src/utils/routeNavigation';
import fs from 'node:fs';
import path from 'node:path';

function BackHandlerHarness({
  active,
  onBack,
}: {
  active: boolean;
  onBack: () => void;
}) {
  useBackHandler(active, onBack);
  return null;
}

describe('Comprehensive Whole-App & Back Navigation Suite', () => {
  let container: HTMLDivElement;
  let root: ReactDOM.Root;

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    _resetBackStackForTests();
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = ReactDOM.createRoot(container);
  });

  describe('1. Hardware Back LIFO Local Stack & Priority Order', () => {
    it('executes local back handlers in strict LIFO order', () => {
      const calls: string[] = [];
      const unreg1 = registerLocalBackHandler('outer', () => calls.push('outer'));
      const unreg2 = registerLocalBackHandler('inner', () => calls.push('inner'));

      expect(hasActiveLocalBackHandler()).toBe(true);
      expect(consumeTopLocalBackHandler()).toBe(true);
      expect(calls).toEqual(['inner']);

      unreg2();
      expect(consumeTopLocalBackHandler()).toBe(true);
      expect(calls).toEqual(['inner', 'outer']);

      unreg1();
      expect(hasActiveLocalBackHandler()).toBe(false);
      expect(consumeTopLocalBackHandler()).toBe(false);
    });

    it('prioritizes app-level modal > local back handler > drawer > subview > tab history > home > exit', () => {
      const onCloseModal = vi.fn();
      const onLocalBack = vi.fn(() => true);
      const onCloseDrawer = vi.fn();
      const onBackSubView = vi.fn(() => true);
      const onNavigateBackTab = vi.fn();
      const onNavigateHome = vi.fn();
      const onExitApp = vi.fn();

      // App-level modal wins over local back
      handleHardwareBackAction({
        activeModal: 'isPremiumModalOpen',
        hasLocalBack: true,
        isDrawerOpen: true,
        activeTab: 'profile',
        hasSubView: true,
        canGoBackTab: true,
        onCloseModal,
        onLocalBack,
        onCloseDrawer,
        onBackSubView,
        onNavigateBackTab,
        onNavigateHome,
        onExitApp,
      });
      expect(onCloseModal).toHaveBeenCalledWith('isPremiumModalOpen');
      expect(onLocalBack).not.toHaveBeenCalled();

      // Local back wins over drawer & subview & tab history
      handleHardwareBackAction({
        activeModal: null,
        hasLocalBack: true,
        isDrawerOpen: true,
        activeTab: 'profile',
        hasSubView: true,
        canGoBackTab: true,
        onCloseModal,
        onLocalBack,
        onCloseDrawer,
        onBackSubView,
        onNavigateBackTab,
        onNavigateHome,
        onExitApp,
      });
      expect(onLocalBack).toHaveBeenCalledTimes(1);
      expect(onCloseDrawer).not.toHaveBeenCalled();
      expect(onBackSubView).not.toHaveBeenCalled();
      expect(onNavigateBackTab).not.toHaveBeenCalled();
    });

    it('tracks and consumes sentinel-pop ignore markers accurately', () => {
      expect(consumeIgnoreNextSentinelPop()).toBe(false);
      markIgnoreNextSentinelPop();
      markIgnoreNextSentinelPop();
      expect(consumeIgnoreNextSentinelPop()).toBe(true);
      expect(consumeIgnoreNextSentinelPop()).toBe(true);
      expect(consumeIgnoreNextSentinelPop()).toBe(false);
    });
  });

  describe('2. useBackHandler Hook Behavior', () => {
    it('pushes history sentinel on activation and triggers onBack via consumeTopLocalBackHandler', async () => {
      const pushSpy = vi.spyOn(window.history, 'pushState');
      const onBack = vi.fn();

      await act(async () => {
        root.render(<BackHandlerHarness active={false} onBack={onBack} />);
      });
      expect(hasActiveLocalBackHandler()).toBe(false);
      expect(pushSpy).not.toHaveBeenCalled();

      await act(async () => {
        root.render(<BackHandlerHarness active={true} onBack={onBack} />);
      });
      expect(hasActiveLocalBackHandler()).toBe(true);
      expect(pushSpy).toHaveBeenCalledTimes(1);
      expect(window.history.state?.dishaLocalBackId).toBeTruthy();

      expect(consumeTopLocalBackHandler()).toBe(true);
      expect(onBack).toHaveBeenCalledTimes(1);

      await act(async () => {
        root.unmount();
      });
      container.remove();
    });

    it('pops sentinel safely on UI close, but skips history.back() if route already navigated', async () => {
      vi.useFakeTimers();
      const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});
      const onBack = vi.fn();

      await act(async () => {
        root.render(<BackHandlerHarness active={true} onBack={onBack} />);
      });
      expect(window.history.state?.dishaLocalBackId).toBeTruthy();

      // Case A: Closed via UI without changing route -> cleans sentinel
      await act(async () => {
        root.render(<BackHandlerHarness active={false} onBack={onBack} />);
      });
      await act(async () => {
        vi.runAllTimers();
      });
      expect(backSpy).toHaveBeenCalledTimes(1);
      expect(consumeIgnoreNextSentinelPop()).toBe(true);

      // Case B: Closed as part of route navigation -> does NOT pop new route
      backSpy.mockClear();
      await act(async () => {
        root.render(<BackHandlerHarness active={true} onBack={onBack} />);
      });
      window.history.pushState({ tab: 'topics' }, '', '/topics');
      await act(async () => {
        root.render(<BackHandlerHarness active={false} onBack={onBack} />);
      });
      await act(async () => {
        vi.runAllTimers();
      });
      expect(backSpy).not.toHaveBeenCalled();

      await act(async () => {
        root.unmount();
      });
      container.remove();
      vi.useRealTimers();
    });
  });

  describe('3. WrongTab & Hierarchical Chapter URL Resolution', () => {
    it('preserves /wrong clean path when no chapter is selected, and ?chapter= when selected', () => {
      expect(buildCanonicalPath('wrong', null, null, null, null, null, null, null, false)).toBe('/wrong');
      const withChap = buildCanonicalPath('wrong', null, null, 'chap_raj_geo', null, null, null, null, false);
      expect(withChap).toBe('/wrong?chapter=chap_raj_geo');

      const parsed = resolvePathToNavigationState('/wrong', new URLSearchParams('chapter=chap_raj_geo'));
      expect(parsed.tab).toBe('wrong');
      expect(parsed.chapterId).toBe('chap_raj_geo');
    });
  });

  describe('4. App.tsx & Tab Back-Navigation Wiring Audit', () => {
    it('verifies App.tsx resets tabHistory on home, avoids stale popstate closures, and covers all modals', () => {
      const appContent = [
        fs.readFileSync(path.resolve(import.meta.dirname, '../src/hooks/app/useAppBackNavigation.ts'), 'utf8'),
        fs.readFileSync(path.resolve(import.meta.dirname, '../src/components/app/AppTabContent.tsx'), 'utf8'),
      ].join('\n');
      expect(appContent).toContain("if (activeTab === 'home') {\n      tabHistoryRef.current = ['home'];");
      expect(appContent).toContain('popStateContextRef.current =');
      expect(appContent).toContain('s.isPremiumModalOpen');
      expect(appContent).toContain('s.seoLandingQuestion');
      expect(appContent).toContain("activeTab === 'analyzer'");
      expect(appContent).toContain('hasActiveLocalBackHandler()');
      expect(appContent).toContain('consumeIgnoreNextSentinelPop()');
      expect(appContent).toContain('pendingSessionUrlCleanupRef');
      expect(appContent).toContain('onBack={handleNavigateBackTab}');
    });

    it('verifies App.tsx includes isAddSubTopicOpen and clears htmlImportSubTopicId across both back paths', () => {
      const appContent = fs.readFileSync(path.resolve(import.meta.dirname, '../src/hooks/app/useAppBackNavigation.ts'), 'utf8');

      const anyModalMatch = appContent.match(/const isAnyModalOpen = Boolean\(([\s\S]*?)\);/);
      expect(anyModalMatch?.[1]).toContain('isAddSubTopicOpen');

      const popCtxMatch = appContent.match(/popStateContextRef\.current = \{([\s\S]*?)\};/);
      expect(popCtxMatch?.[1]).toContain('isAddSubTopicOpen');

      expect(appContent).toMatch(/if \(s\.isAddSubTopicOpen\)\s*\{\s*setIsAddSubTopicOpen\(false\);\s*return;\s*\}/);
      expect(appContent).toMatch(/if \(s\.isHTMLImportOpen\)\s*\{\s*setIsHTMLImportOpen\(false\);\s*setHtmlImportSubTopicId\(undefined\);\s*return;\s*\}/);

      const capBackStart = appContent.indexOf('return registerCapacitorBackListener(() => {');
      const capBackBlock = appContent.slice(capBackStart, capBackStart + 9000);
      expect(capBackBlock).toContain("else if (isAddSubTopicOpen) activeModal = 'isAddSubTopicOpen';");
      expect(capBackBlock).toMatch(/else if \(modalName === 'isAddSubTopicOpen'\)\s*\{\s*setIsAddSubTopicOpen\(false\);/);
      expect(capBackBlock).toMatch(/else if \(modalName === 'isHTMLImportOpen'\)\s*\{\s*setIsHTMLImportOpen\(false\);\s*setHtmlImportSubTopicId\(undefined\);/);
      const depArrayMatch = capBackBlock.match(/\}, \[([\s\S]*?)\]\);/);
      expect(depArrayMatch?.[1]).toContain('isAddSubTopicOpen');
    });

    it('verifies English-only exit prompt in hardwareBackButton.ts', () => {
      const hbContent = fs.readFileSync(
        path.resolve(import.meta.dirname, '../src/utils/hardwareBackButton.ts'),
        'utf8'
      );
      expect(hbContent).toContain("showExitToast('Press back again to exit')");
      expect(hbContent).not.toContain('बाहर निकलने के लिए');
    });

    it('verifies MCQSessionModal closes completed result screen on browser popstate', () => {
      const mcqContent = fs.readFileSync(
        path.resolve(import.meta.dirname, '../src/components/MCQSessionModal.tsx'),
        'utf8'
      );
      expect(mcqContent).toContain('else if (s.isCompleted)');
    });
  });
});
