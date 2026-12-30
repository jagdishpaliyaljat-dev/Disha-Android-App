import * as React from "react";
import { AnimatePresence, motion, animate, useMotionValue, useTransform } from "motion/react";
import { motionGate, motionTokens, springs } from "../../lib/motion-tokens";
import { triggerHaptic } from "../../utils/audioFeedback";

export interface RangeSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  label: string;
  unit?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function snapToStep(raw: number, min: number, max: number, step: number): number {
  const safeStep = step > 0 ? step : 1;
  const snapped = Math.round((raw - min) / safeStep) * safeStep + min;
  return clamp(snapped, min, max);
}

/**
 * Tactile range slider with native `<input type="range">` keyboard/screen-reader overlay:
 * - Thumb tracks pointer 1:1 while dragging (zero spring lag)
 * - Springs smoothly to the snapped value on release via `springs.control`
 * - Floating value bubble rolls its digits vertically via GPU `transform`
 * - Drops movement under `prefers-reduced-motion` while keeping crisp value feedback
 */
export const RangeSlider: React.FC<RangeSliderProps> = ({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  unit = "",
  disabled = false,
  id,
  className = "",
}) => {
  const autoId = React.useId();
  const inputId = id ?? autoId;
  const trackRef = React.useRef<HTMLDivElement>(null);
  const draggingRef = React.useRef(false);
  const snapAnimRef = React.useRef<{ stop: () => void } | null>(null);
  const prefersReduced = motionGate.prefersReduced();

  const [isDragging, setIsDragging] = React.useState(false);
  const [isFocused, setIsFocused] = React.useState(false);

  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) && max > safeMin ? max : safeMin + 1;
  const safeValue = clamp(Number.isFinite(value) ? value : safeMin, safeMin, safeMax);
  const rangeSpan = safeMax - safeMin;
  const targetPct = ((safeValue - safeMin) / rangeSpan) * 100;

  const pct = useMotionValue(targetPct);
  // Translate a full-width overlay by percentage of track width (compositor-only transform, zero layout `left`).
  const thumbX = useTransform(pct, (p) => `${p}%`);
  const fillScaleX = useTransform(pct, (p) => p / 100);

  React.useEffect(() => {
    if (draggingRef.current) return;
    snapAnimRef.current?.stop();
    if (prefersReduced) {
      pct.set(targetPct);
      snapAnimRef.current = null;
    } else {
      snapAnimRef.current = animate(pct, targetPct, springs.control);
    }
    return () => {
      snapAnimRef.current?.stop();
      snapAnimRef.current = null;
    };
  }, [targetPct, pct, prefersReduced]);

  const computeFromClientX = (clientX: number): { rawPct: number; snapped: number } | null => {
    const el = trackRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    const rawValue = safeMin + ratio * rangeSpan;
    const snapped = snapToStep(rawValue, safeMin, safeMax, step);
    return { rawPct: ratio * 100, snapped };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    snapAnimRef.current?.stop();
    snapAnimRef.current = null;
    draggingRef.current = true;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Synthetic/unsupported environments safely degrade.
    }
    const res = computeFromClientX(e.clientX);
    if (res) {
      pct.set(res.rawPct);
      if (res.snapped !== safeValue) {
        onChange(res.snapped);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || disabled) return;
    const res = computeFromClientX(e.clientX);
    if (!res) return;
    // 1:1 tracking while dragging (zero spring lag)
    pct.set(res.rawPct);
    if (res.snapped !== safeValue) {
      onChange(res.snapped);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore if already released.
    }
    const res = computeFromClientX(e.clientX);
    const finalVal = res ? res.snapped : safeValue;
    const finalPct = ((finalVal - safeMin) / rangeSpan) * 100;
    if (res && res.snapped !== safeValue) {
      onChange(res.snapped);
    }
    triggerHaptic("light");
    snapAnimRef.current?.stop();
    if (prefersReduced) {
      pct.set(finalPct);
      snapAnimRef.current = null;
    } else {
      snapAnimRef.current = animate(pct, finalPct, springs.control);
    }
  };

  const showBubble = isDragging || isFocused;
  const displayValue = `${safeValue}${unit}`;

  return (
    <div className={`relative w-full pt-2 pb-1 select-none ${disabled ? "opacity-50" : ""} ${className}`}>
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="relative flex h-9 items-center touch-none cursor-pointer"
      >
        {/* Background track */}
        <div className="relative h-2 w-full rounded-full bg-slate-200 dark:bg-ink-700 overflow-hidden">
          <motion.div
            aria-hidden="true"
            style={{ scaleX: fillScaleX }}
            className="h-full w-full origin-left rounded-full bg-disha-purple dark:bg-disha-purple-light"
          />
        </div>

        {/* Thumb + floating rolling-digit bubble (100% GPU transform track) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2"
        >
          <motion.div
            style={{ x: thumbX }}
            className="relative w-full"
          >
            <div className="relative inline-flex -translate-x-1/2 items-center justify-center">
          <AnimatePresence>
            {showBubble && (
              <motion.div
                data-testid="slider-value-bubble"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: prefersReduced ? 0 : 4,
                  scale: prefersReduced ? 1 : 0.92,
                  transition: { duration: motionTokens.duration.instant, ease: motionTokens.easing.standard },
                }}
                transition={{
                  duration: prefersReduced ? motionTokens.duration.instant : motionTokens.duration.hover,
                  ease: motionTokens.easing.expoOut,
                }}
                className="absolute -top-9 left-1/2 -translate-x-1/2 flex items-center justify-center rounded-lg bg-slate-900 dark:bg-white px-2 py-0.5 text-xs font-bold text-white dark:text-slate-900 shadow-md tabular-nums whitespace-nowrap"
              >
                <span className="relative inline-flex overflow-hidden">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={safeValue}
                      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                      transition={{ duration: prefersReduced ? motionTokens.duration.instant : motionTokens.duration.hover, ease: motionTokens.easing.expoOut }}
                    >
                      {displayValue}
                    </motion.span>
                  </AnimatePresence>
                </span>
              </motion.div>
            )}
          </AnimatePresence>

              <div
                className={`h-5 w-5 rounded-full border-2 border-disha-purple bg-white shadow-sm transition-transform duration-[100ms] ${
                  isDragging && !prefersReduced ? "scale-110" : "scale-100"
                }`}
              />
            </div>
          </motion.div>
        </div>

        {/* Native accessible range input overlay for keyboard & screen readers */}
        <input
          id={inputId}
          type="range"
          min={safeMin}
          max={safeMax}
          step={step}
          value={safeValue}
          disabled={disabled}
          aria-label={label}
          onChange={(e) => {
            const next = snapToStep(Number(e.target.value), safeMin, safeMax, step);
            onChange(next);
          }}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          className="absolute inset-0 h-full w-full opacity-0 cursor-pointer focus-visible:outline-none disabled:cursor-not-allowed peer"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-5 rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-disha-purple dark:peer-focus-visible:outline-disha-purple-light"
        />
      </div>
    </div>
  );
};

export default RangeSlider;
