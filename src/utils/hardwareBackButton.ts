import { App as CapacitorApp } from '@capacitor/app';
import { isNativePlatform } from './mobileAuthService';

export interface HardwareBackContext {
  activeModal: string | null;
  hasLocalBack?: boolean;
  isDrawerOpen: boolean;
  activeTab: string;
  hasSubView?: boolean;
  canGoBackTab?: boolean;
  onCloseModal: (modalName: string) => void;
  onLocalBack?: () => boolean | void;
  onCloseDrawer: () => void;
  onBackSubView?: () => boolean | void;
  onNavigateBackTab?: () => void;
  onNavigateHome: () => void;
  onExitApp: () => void;
}

interface LocalBackEntry {
  id: string;
  onBack: () => void;
}

const localBackStack: LocalBackEntry[] = [];
let ignoreNextSentinelPopCount = 0;

/**
 * Registers a local modal/subview back handler on a LIFO stack.
 * Returns an unregister callback.
 */
export function registerLocalBackHandler(id: string, onBack: () => void): () => void {
  const existingIdx = localBackStack.findIndex((item) => item.id === id);
  if (existingIdx !== -1) {
    localBackStack.splice(existingIdx, 1);
  }
  localBackStack.push({ id, onBack });
  return () => {
    const idx = localBackStack.findIndex((item) => item.id === id);
    if (idx !== -1) {
      localBackStack.splice(idx, 1);
    }
  };
}

/**
 * Returns true if any component-local modal/subview back handler is active.
 */
export function hasActiveLocalBackHandler(): boolean {
  return localBackStack.length > 0;
}

/**
 * Executes the top-most component-local back handler (LIFO).
 */
export function consumeTopLocalBackHandler(): boolean {
  const top = localBackStack[localBackStack.length - 1];
  if (!top) return false;
  top.onBack();
  return true;
}

/**
 * Marks the next programmatic history.back() sentinel pop so App.tsx popstate ignores URL re-resolution.
 */
export function markIgnoreNextSentinelPop(): void {
  ignoreNextSentinelPopCount += 1;
}

/**
 * Consumes one pending programmatic sentinel pop marker if present.
 */
export function consumeIgnoreNextSentinelPop(): boolean {
  if (ignoreNextSentinelPopCount > 0) {
    ignoreNextSentinelPopCount -= 1;
    return true;
  }
  return false;
}

/**
 * Clears local back stack and sentinel counters (for unit tests).
 */
export function _resetBackStackForTests(): void {
  localBackStack.length = 0;
  ignoreNextSentinelPopCount = 0;
}

let lastBackPressTime = 0;

/**
 * Resets the double-tap exit timer (useful for deterministic unit tests).
 */
export function _resetBackPressTimeForTests(): void {
  lastBackPressTime = 0;
}

/**
 * Pure evaluation function that determines and executes the priority back action.
 * Priority order:
 * 1. Close active app-level modal overlay if open
 * 2. Close component-local modal/subview back handler (LIFO)
 * 3. Close navigation drawer if open
 * 4. Step back in nested hierarchical subview (Topic -> Chapter -> Subject -> Root)
 * 5. Step back through tab navigation history (Profile -> Live Tests -> Home)
 * 6. Navigate to 'home' tab if currently on any other tab
 * 7. Exit application if already on root 'home' screen
 */
export function handleHardwareBackAction(ctx: HardwareBackContext): boolean {
  // 1. Close active modal if open
  if (ctx.activeModal) {
    ctx.onCloseModal(ctx.activeModal);
    return true;
  }

  // 2. Close active component-local modal/subview handler
  if (ctx.hasLocalBack && ctx.onLocalBack) {
    const handled = ctx.onLocalBack();
    if (handled !== false) {
      return true;
    }
  }

  // 3. Close navigation drawer if open
  if (ctx.isDrawerOpen) {
    ctx.onCloseDrawer();
    return true;
  }

  // 4. Hierarchical drill-down subview navigation
  if (ctx.hasSubView && ctx.onBackSubView) {
    const handled = ctx.onBackSubView();
    if (handled !== false) {
      return true;
    }
  }

  // 5. Tab navigation history stack
  if (ctx.canGoBackTab && ctx.onNavigateBackTab) {
    ctx.onNavigateBackTab();
    return true;
  }

  // 6. Navigate to root 'home' tab if on another tab
  if (ctx.activeTab !== 'home') {
    ctx.onNavigateHome();
    return true;
  }

  // 7. Already at root 'home' screen: trigger exit logic
  ctx.onExitApp();
  return true;
}

/**
 * Registers native Capacitor hardware back button listener with 2-second double-tap exit safeguard.
 * Double-tap exit triggers ONLY when at the root home view with no modals, drawers, subviews, or tab history.
 */
export function registerCapacitorBackListener(
  getContext: () => HardwareBackContext,
  showExitToast?: (message: string) => void
): () => void {
  if (!isNativePlatform()) {
    return () => {};
  }

  let removeListener: (() => void) | null = null;
  let cancelled = false;

  try {
    const handle = CapacitorApp.addListener('backButton', () => {
      const ctx = getContext();

      // Only prompt or exit when completely at root home (no overlays, no local modals, no subviews, no tab history)
      const isAtRootHome =
        !ctx.activeModal &&
        !ctx.hasLocalBack &&
        !ctx.isDrawerOpen &&
        !ctx.hasSubView &&
        ctx.activeTab === 'home' &&
        !ctx.canGoBackTab;

      if (isAtRootHome) {
        const now = Date.now();
        if (now - lastBackPressTime < 2000) {
          CapacitorApp.exitApp();
        } else {
          lastBackPressTime = now;
          if (showExitToast) {
            showExitToast('Press back again to exit');
          }
        }
        return;
      }

      handleHardwareBackAction(ctx);
    });

    handle.then((sub) => {
      if (cancelled) {
        sub.remove();
        return;
      }
      removeListener = () => sub.remove();
    }).catch(() => {});
  } catch (err) {
    console.warn('Capacitor backButton listener registration skipped:', err);
  }

  return () => {
    cancelled = true;
    if (removeListener) {
      removeListener();
      removeListener = null;
    }
  };
}
