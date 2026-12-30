import { motionGate } from "../lib/motion-tokens";

export type ViewTransitionDirection = "forward" | "back" | "fade";

type DocumentWithVT = Document & {
  startViewTransition?: (callback: () => void) => {
    ready?: Promise<void>;
    finished?: Promise<void>;
    skipTransition?: () => void;
  };
};

/**
 * Feature-detects the native browser/WebView View Transitions API.
 */
export function supportsViewTransitions(): boolean {
  return (
    typeof document !== "undefined" &&
    typeof (document as DocumentWithVT).startViewTransition === "function"
  );
}

let activeTransitionSeq = 0;

/**
 * Runs a state update inside `document.startViewTransition` when supported and
 * permitted by reduced-motion and device capability checks. Degrades cleanly
 * to an immediate `update()` call everywhere else and never throws on rapid taps.
 */
export function runViewTransition(
  update: () => void,
  direction: ViewTransitionDirection = "fade",
  flush?: (fn: () => void) => void
): void {
  const isNativeAndroidWebView =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("native-android");
  if (
    isNativeAndroidWebView ||
    !supportsViewTransitions() ||
    motionGate.prefersReduced() ||
    motionGate.isLowEnd()
  ) {
    update();
    return;
  }

  const root = document.documentElement;
  const seq = ++activeTransitionSeq;
  root.setAttribute("data-vt-direction", direction);
  try {
    const vt = (document as DocumentWithVT).startViewTransition!(() => {
      if (flush) flush(update);
      else update();
    });
    if (vt?.ready && typeof vt.ready.catch === "function") {
      vt.ready.catch(() => {});
    }
    if (vt?.finished && typeof vt.finished.finally === "function") {
      vt.finished
        .catch(() => {})
        .finally(() => {
          if (seq === activeTransitionSeq) {
            root.removeAttribute("data-vt-direction");
          }
        });
    } else if (seq === activeTransitionSeq) {
      root.removeAttribute("data-vt-direction");
    }
  } catch {
    if (seq === activeTransitionSeq) {
      root.removeAttribute("data-vt-direction");
    }
    update();
  }
}
