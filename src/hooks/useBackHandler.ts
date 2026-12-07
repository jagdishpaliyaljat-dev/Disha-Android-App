import { useEffect, useId, useRef } from 'react';
import {
  markIgnoreNextSentinelPop,
  registerLocalBackHandler,
} from '../utils/hardwareBackButton';

/**
 * Registers a component-local modal or sub-view with both the Android hardware
 * back button stack and browser/PWA history (`popstate`) so pressing Back
 * dismisses the local overlay cleanly without leaving the current page.
 */
export function useBackHandler(isActive: boolean, onBack: () => void): void {
  const reactId = useId();
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!isActive) return;

    const entryId = `local_back_${reactId}`;
    const unregister = registerLocalBackHandler(entryId, () => {
      onBackRef.current();
    });

    let pushedSentinel = false;
    if (typeof window !== 'undefined') {
      try {
        window.history.pushState(
          { dishaLocalBackId: entryId },
          '',
          window.location.href
        );
        pushedSentinel = true;
      } catch {
        // Ignore History API errors in restricted contexts
      }
    }

    return () => {
      unregister();
      if (pushedSentinel && typeof window !== 'undefined') {
        // Defer sentinel cleanup past React commit + App.tsx URL pushState effects
        // so closing a modal as part of tab navigation never pops the new route.
        setTimeout(() => {
          try {
            if (window.history.state?.dishaLocalBackId === entryId) {
              markIgnoreNextSentinelPop();
              window.history.back();
            }
          } catch {
            // Ignore History API errors
          }
        }, 0);
      }
    };
  }, [isActive, reactId]);
}
