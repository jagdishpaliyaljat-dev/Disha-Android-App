// Web Audio API synthesized feedback (no external assets needed, 100% offline)

let audioCtx: AudioContext | null = null;

/**
 * Defer audio / haptic work off the synchronous click/tap handler so React
 * state updates and visual feedback paint on the very next frame without
 * waiting on Android WebView AudioContext initialization or JNI vibrate IPC.
 */
function deferFeedback(fn: () => void): void {
  if (typeof window === "undefined") return;
  window.setTimeout(() => {
    try {
      fn();
    } catch {
      // Ignore audio/vibration errors on restricted environments
    }
  }, 0);
}

function getAudioContext(): AudioContext | null {
  try {
    if (!audioCtx && typeof window !== "undefined") {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * Play a pleasant, melodic chime for correct answers
 */
export function playCorrectSound(enabled: boolean = true): void {
  if (!enabled) return;
  deferFeedback(() => {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // First tone (G5: 784Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(784, now);
    gain1.gain.setValueAtTime(0.08, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.18);

    // Second harmonious tone (C6: 1046Hz)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(1046.5, now + 0.1);
    gain2.gain.setValueAtTime(0.1, now + 0.1);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.1);
    osc2.stop(now + 0.35);
  });
}

/**
 * Play a gentle, soft low tone for wrong answers (never harsh)
 */
export function playWrongSound(enabled: boolean = true): void {
  if (!enabled) return;
  deferFeedback(() => {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.linearRampToValueAtTime(180, now + 0.22);

    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  });
}

/**
 * Play a micro subtle tap sound for option selections
 */
export function playClickSound(enabled: boolean = true): void {
  if (!enabled) return;
  deferFeedback(() => {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(600, now);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  });
}

/**
 * Play a subtle high tick for countdown clocks
 */
export function playTickSound(enabled: boolean = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  } catch {
    // Ignore
  }
}

/**
 * Play a triumphant victory fanfare for 100% accuracy / perfect scores
 */
export function playVictoryFanfare(enabled: boolean = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, time: 0.0, dur: 0.16 }, // C5
      { freq: 659.25, time: 0.12, dur: 0.16 }, // E5
      { freq: 783.99, time: 0.24, dur: 0.2 }, // G5
      { freq: 1046.5, time: 0.4, dur: 0.55 }, // C6 (triumphant hold)
    ];

    notes.forEach(({ freq, time, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + time);
      gain.gain.setValueAtTime(0.09, now + time);
      gain.gain.exponentialRampToValueAtTime(0.001, now + time + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + time);
      osc.stop(now + time + dur);
    });
  } catch {
    // Ignore audio restrictions
  }
}

const DEFAULT_HAPTIC_SCALE = 0.4; // 60% reduction from original intensity/duration
const HAPTIC_COOLDOWN_MS = 60;
let lastHapticAtMs = 0;

type DishaHapticsBridge = {
  pulse(options: { type: string; scale?: number }): Promise<void>;
};

let cachedDishaHaptics: DishaHapticsBridge | null = null;
let triedRegisteringDishaHaptics = false;

async function getDishaHapticsPlugin(): Promise<DishaHapticsBridge | null> {
  if (triedRegisteringDishaHaptics) return cachedDishaHaptics;
  triedRegisteringDishaHaptics = true;
  try {
    const { registerPlugin } = await import("@capacitor/core");
    cachedDishaHaptics = registerPlugin<DishaHapticsBridge>("DishaHaptics");
  } catch {
    cachedDishaHaptics = null;
  }
  return cachedDishaHaptics;
}

/**
 * Trigger gentle haptic feedback on Android (via amplitude-controlled DishaHaptics,
 * defaulting to 60% softer scale = 0.4) with graceful fallback to shortened
 * @capacitor/haptics pulses and Web Vibration API in browsers.
 */
export function triggerHaptic(
  type: "light" | "medium" | "success" | "warning" | "error" = "light",
  enabled: boolean = true,
  scale: number = DEFAULT_HAPTIC_SCALE
): void {
  if (!enabled || typeof window === "undefined") {
    return;
  }
  const now = Date.now();
  if (now - lastHapticAtMs < HAPTIC_COOLDOWN_MS) {
    return;
  }
  lastHapticAtMs = now;

  const clampedScale = Number.isFinite(scale) ? Math.min(1, Math.max(0.1, scale)) : DEFAULT_HAPTIC_SCALE;

  deferFeedback(() => {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.()) {
      getDishaHapticsPlugin()
        .then((plugin) => {
          if (plugin) {
            return plugin.pulse({ type, scale: clampedScale });
          }
          return Promise.reject(new Error("DishaHaptics unavailable"));
        })
        .catch(() =>
          import("@capacitor/haptics")
            .then(({ Haptics }) => {
              // Fallback uses shortened single pulses instead of WARNING's 210ms continuous 255 buzz.
              const duration =
                type === "light"
                  ? 8
                  : type === "medium"
                  ? 10
                  : type === "success"
                  ? 10
                  : type === "warning"
                  ? 12
                  : 14;
              return Haptics.vibrate({ duration: Math.max(6, Math.round(duration * (clampedScale / DEFAULT_HAPTIC_SCALE))) });
            })
            .catch(() => {
              // Ignore if native haptics plugin is unavailable
            })
        );
      return;
    }

    if (typeof navigator === "undefined" || !("vibrate" in navigator)) {
      return;
    }
    if (type === "light") {
      navigator.vibrate(5);
    } else if (type === "medium") {
      navigator.vibrate(8);
    } else if (type === "success") {
      navigator.vibrate([6, 25, 6]);
    } else if (type === "warning") {
      navigator.vibrate([10, 30, 8]);
    } else {
      navigator.vibrate([10, 30, 10]);
    }
  });
}

export const playSuccessSound = playCorrectSound;
