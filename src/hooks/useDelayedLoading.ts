import { useEffect, useRef, useState } from "react";

export interface DelayedLoadingOptions {
  /** Delay before showing a loader so sub-300ms responses never flash. Default: 300ms. */
  delayMs?: number;
  /** Minimum duration to keep a loader visible once shown. Default: 400ms. */
  minVisibleMs?: number;
}

/**
 * Prevents sub-300ms spinner flashes and ensures shown loaders stay visible
 * long enough (>= 400ms) not to strobe on fast local/cached reads.
 */
export function useDelayedLoading(
  isLoading: boolean,
  options: DelayedLoadingOptions = {}
): boolean {
  const { delayMs = 300, minVisibleMs = 400 } = options;
  const [visible, setVisible] = useState<boolean>(delayMs <= 0 && isLoading);
  const shownAtRef = useRef<number | null>(delayMs <= 0 && isLoading ? Date.now() : null);
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (delayTimerRef.current) {
      clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }

    if (isLoading) {
      if (visible) return;
      if (delayMs <= 0) {
        shownAtRef.current = Date.now();
        setVisible(true);
        return;
      }
      delayTimerRef.current = setTimeout(() => {
        delayTimerRef.current = null;
        shownAtRef.current = Date.now();
        setVisible(true);
      }, delayMs);
      return;
    }

    if (!visible) {
      shownAtRef.current = null;
      return;
    }

    const elapsed = shownAtRef.current === null ? minVisibleMs : Date.now() - shownAtRef.current;
    const remaining = Math.max(0, minVisibleMs - elapsed);
    if (remaining === 0) {
      shownAtRef.current = null;
      setVisible(false);
      return;
    }

    hideTimerRef.current = setTimeout(() => {
      hideTimerRef.current = null;
      shownAtRef.current = null;
      setVisible(false);
    }, remaining);
  }, [isLoading, visible, delayMs, minVisibleMs]);

  useEffect(() => {
    return () => {
      if (delayTimerRef.current) clearTimeout(delayTimerRef.current);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  return visible;
}
