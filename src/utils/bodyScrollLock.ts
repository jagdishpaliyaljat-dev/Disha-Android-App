/**
 * Ref-counted `document.body.style.overflow` lock utility.
 *
 * Prevents overlapping modals/drawers from permanently trapping the app in
 * `overflow: hidden` when they mount/unmount out of order.
 */
let activeLocks = 0;
let originalOverflow = "";

export function acquireBodyScrollLock(): () => void {
  if (typeof document === "undefined") {
    return () => {};
  }

  if (activeLocks === 0) {
    originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  activeLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks === 0 && typeof document !== "undefined") {
      document.body.style.overflow = originalOverflow;
      originalOverflow = "";
    }
  };
}

export function getActiveBodyScrollLockCount(): number {
  return activeLocks;
}

export function repairLeakedBodyScrollLock(): void {
  if (typeof document === "undefined") return;
  if (activeLocks === 0 && document.body.style.overflow === "hidden") {
    document.body.style.overflow = "";
    originalOverflow = "";
  }
}

export function resetBodyScrollLockForTests(): void {
  activeLocks = 0;
  originalOverflow = "";
  if (typeof document !== "undefined") {
    document.body.style.overflow = "";
  }
}
