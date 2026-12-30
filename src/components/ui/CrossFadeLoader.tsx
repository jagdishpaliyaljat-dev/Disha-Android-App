import * as React from "react";
import { useDelayedLoading } from "../../hooks/useDelayedLoading";

export interface CrossFadeLoaderProps {
  loading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  /** Delay before showing skeleton (0ms for initial mount skeletons, 300ms for refetches). */
  delayMs?: number;
  /** Minimum time skeleton remains visible once shown. Default: 400ms. */
  minVisibleMs?: number;
  className?: string;
}

/**
 * Transitions smoothly from an exact-shape skeleton to real content over 200ms
 * without blocking the rest of the page for a partial load.
 */
export const CrossFadeLoader: React.FC<CrossFadeLoaderProps> = ({
  loading,
  skeleton,
  children,
  delayMs = 0,
  minVisibleMs = 400,
  className = "",
}) => {
  const showSkeleton = useDelayedLoading(loading, { delayMs, minVisibleMs });
  const hasShownSkeletonRef = React.useRef(showSkeleton);

  React.useEffect(() => {
    if (showSkeleton) {
      hasShownSkeletonRef.current = true;
    }
  }, [showSkeleton]);

  if (showSkeleton) {
    return <div className={className}>{skeleton}</div>;
  }

  return (
    <div
      className={`${hasShownSkeletonRef.current ? "disha-crossfade-in" : ""} ${className}`.trim()}
    >
      {children}
    </div>
  );
};

export default CrossFadeLoader;
