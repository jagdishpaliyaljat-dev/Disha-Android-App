import confetti from "canvas-confetti";
import { isNativePlatform } from "./mobileAuthService";

/**
 * Returns false on native Android/iOS WebViews and for reduced-motion users.
 * Full-screen canvas-confetti overlays (position: fixed, inset: 0, z-index: 9999)
 * can stall hardware-accelerated Android WebView GPU compositors and flash the
 * entire screen solid blank white for 2–4 seconds until the canvas tears down.
 */
export function shouldUseCanvasConfetti(): boolean {
  if (typeof window === "undefined") return false;
  if (isNativePlatform()) return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  return true;
}

/**
 * Safely triggers canvas-confetti only on desktop/mobile web browsers where
 * full-screen 2D canvas compositing is reliable. No-op inside native APKs.
 */
export function fireSafeConfetti(options: confetti.Options): void {
  if (!shouldUseCanvasConfetti()) return;
  try {
    confetti({
      disableForReducedMotion: true,
      ...options,
    });
  } catch {
    // Ignore confetti canvas errors on unsupported environments
  }
}

export function resetSafeConfetti(): void {
  try {
    confetti.reset?.();
  } catch {
    // Ignore cleanup errors
  }
}
