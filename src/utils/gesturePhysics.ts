/**
 * Pure, framework-free gesture physics math shared across Web & Capacitor WebView.
 * Implements asymptotic rubber-banding, projected end-point snapping,
 * velocity/distance dismissal evaluation, multi-detent targeting, and card tilt.
 */

export interface SwipeDismissOptions {
  /** Fraction of surface dimension required to commit dismissal. Defaults to 0.35. */
  ratio?: number;
  /** Minimum release velocity (px/s) that forces dismissal even for a short flick. Defaults to 800. */
  velocityThreshold?: number;
}

/**
 * Asymptotic iOS-style rubber-band resistance past a drag boundary.
 * Scales smoothly with initial slope `constant` and never exceeds `dimension`.
 */
export function rubberBand(
  overshoot: number,
  dimension: number = 300,
  constant: number = 0.55
): number {
  if (!Number.isFinite(overshoot) || overshoot === 0) return 0;
  if (!Number.isFinite(dimension) || dimension <= 0) return 0;
  if (!Number.isFinite(constant) || constant <= 0) return 0;
  const sign = Math.sign(overshoot);
  const abs = Math.abs(overshoot);
  return (sign * abs * constant * dimension) / (dimension + constant * abs);
}

/**
 * Predicts where a gesture would come to rest given current position and velocity (px/s).
 * Defaults to a 0.2s deceleration horizon matching common mobile sheet physics.
 */
export function projectEnd(
  position: number,
  velocityPxPerSec: number,
  decelerationSeconds: number = 0.2
): number {
  const safePos = Number.isFinite(position) ? position : 0;
  const safeVel = Number.isFinite(velocityPxPerSec) ? velocityPxPerSec : 0;
  const safeDecel = Number.isFinite(decelerationSeconds) && decelerationSeconds >= 0
    ? decelerationSeconds
    : 0;
  return safePos + safeVel * safeDecel;
}

/**
 * Evaluates whether a drag release should dismiss a toast, drawer, or bottom sheet.
 * Dismisses when either the raw displacement OR projected end-point reaches `sizePx * ratio`,
 * OR when the release speed meets `velocityThreshold` (px/s).
 */
export function shouldDismissSwipe(
  offsetPx: number,
  velocityPxPerSec: number,
  sizePx: number,
  opts: SwipeDismissOptions = {}
): boolean {
  const ratio = opts.ratio ?? 0.35;
  const velocityThreshold = opts.velocityThreshold ?? 800;
  const safeSize = Number.isFinite(sizePx) && sizePx > 0 ? sizePx : 0;
  const threshold = safeSize * Math.max(0, ratio);
  const absOffset = Math.abs(Number.isFinite(offsetPx) ? offsetPx : 0);
  const absVelocity = Math.abs(Number.isFinite(velocityPxPerSec) ? velocityPxPerSec : 0);
  const projected = Math.abs(projectEnd(offsetPx, velocityPxPerSec));

  if (absVelocity >= velocityThreshold) return true;
  if (threshold <= 0) return false;
  return absOffset >= threshold || projected >= threshold;
}

/**
 * Picks the closest detent (in px) to a projected rest coordinate.
 * Ready helper for multi-detent bottom sheets (e.g., 30% / 60% / 95%).
 */
export function nearestDetent(projectedPx: number, detentsPx: readonly number[]): number {
  if (!detentsPx || detentsPx.length === 0) return projectedPx;
  let best = detentsPx[0];
  let bestDist = Math.abs(projectedPx - best);
  for (let i = 1; i < detentsPx.length; i++) {
    const candidate = detentsPx[i];
    const dist = Math.abs(projectedPx - candidate);
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * Computes subtle clamped rotation (degrees) for horizontally swiped cards.
 */
export function swipeCardRotation(
  offsetPx: number,
  cardWidthPx: number,
  maxDeg: number = 10
): number {
  if (!Number.isFinite(offsetPx) || !Number.isFinite(cardWidthPx) || cardWidthPx <= 0) return 0;
  if (!Number.isFinite(maxDeg) || maxDeg <= 0) return 0;
  const clamped = Math.max(-1, Math.min(1, offsetPx / cardWidthPx));
  return clamped * maxDeg;
}
