import * as React from "react";
import { motion } from "motion/react";
import { Inbox } from "lucide-react";

/**
 * Premium skeleton system for the admin panel.
 * - Colors come from theme tokens (--disha-skeleton-base/soft) so Light and
 *   Dark modes match their surfaces exactly.
 * - Every block carries `.disha-shimmer` (GPU transform sweep, disabled
 *   automatically under prefers-reduced-motion via index.css).
 * - Shapes mirror real content heights to avoid layout jump (CLS).
 */

const Block: React.FC<{ className?: string }> = ({ className = "" }) => (
  <div aria-hidden="true" className={`admin-skeleton disha-shimmer rounded-md ${className}`} />
);

const SoftBlock: React.FC<{ className?: string }> = ({ className = "" }) => (
  <div aria-hidden="true" className={`admin-skeleton-soft disha-shimmer rounded-md ${className}`} />
);

/** Shimmer List Row Skeleton for Admin Tables & Lists */
export const ListRowSkeleton: React.FC<{ count?: number; className?: string }> = ({
  count = 4,
  className = "",
}) => {
  return (
    <div className={`divide-y admin-border ${className}`} aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between p-4 space-x-4">
          <div className="flex items-center space-x-3.5 flex-1 min-w-0">
            <Block className="w-9 h-9 rounded-xl shrink-0" />
            <div className="space-y-2 flex-1 min-w-0">
              <Block className="h-3.5 w-2/5 max-w-[200px]" />
              <SoftBlock className="h-2.5 w-1/4 max-w-[120px]" />
            </div>
          </div>
          <Block className="w-8 h-8 rounded-xl shrink-0" />
        </div>
      ))}
    </div>
  );
};

/** Shimmer Grid Cards Skeleton for Users, Banners, and Articles */
export const CardGridSkeleton: React.FC<{ count?: number; cols?: 1 | 2 | 3 | 4 }> = ({
  count = 4,
  cols = 2,
}) => {
  const gridCols =
    cols === 1
      ? "grid-cols-1"
      : cols === 3
      ? "grid-cols-1 md:grid-cols-3"
      : cols === 4
      ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-4"
      : "grid-cols-1 md:grid-cols-2";

  return (
    <div className={`grid ${gridCols} gap-4`} aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="admin-surface rounded-[20px] p-5 space-y-4">
          <div className="flex items-center space-x-3.5">
            <Block className="w-12 h-12 rounded-2xl shrink-0" />
            <div className="space-y-2 flex-1 min-w-0">
              <Block className="h-4 w-3/4" />
              <SoftBlock className="h-3 w-1/2" />
            </div>
          </div>
          <div className="pt-3 border-t admin-border flex items-center justify-between">
            <Block className="h-4 w-20" />
            <Block className="w-5 h-5 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
};

/** Shimmer Metrics Cards Skeleton for Admin Overview Dashboard */
export const StatMetricsSkeleton: React.FC<{ count?: number; className?: string }> = ({
  count = 4,
  className = "",
}) => {
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 ${className}`} aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="admin-surface rounded-[20px] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <Block className="h-3 w-24" />
            <Block className="w-9 h-9 rounded-xl shrink-0" />
          </div>
          <Block className="h-7 w-20 rounded-lg" />
          <SoftBlock className="h-2.5 w-28" />
        </div>
      ))}
    </div>
  );
};

/** Shimmer Table Skeleton for Document Explorers and Data Grids */
export const TableSkeleton: React.FC<{ rows?: number; cols?: number }> = ({
  rows = 5,
  cols = 4,
}) => {
  return (
    <div className="w-full overflow-hidden admin-surface rounded-[20px]" aria-hidden="true">
      <div className="admin-subtle p-4 flex items-center gap-4 border-b admin-border">
        {Array.from({ length: cols }).map((_, cIdx) => (
          <Block key={cIdx} className="h-3.5 flex-1" />
        ))}
      </div>
      <div className="divide-y admin-border">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="p-4 flex items-center gap-4">
            {Array.from({ length: cols }).map((_, cIdx) => (
              <SoftBlock
                key={cIdx}
                className="h-3 flex-1"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

/** Form fields skeleton — label + input rows (settings/edit sections). */
export const FormFieldsSkeleton: React.FC<{ fields?: number }> = ({ fields = 4 }) => (
  <div className="space-y-5" aria-hidden="true">
    {Array.from({ length: fields }).map((_, idx) => (
      <div key={idx} className="space-y-2">
        <Block className="h-3 w-32" />
        <Block className="h-11 w-full rounded-xl" />
      </div>
    ))}
    <div className="flex gap-3 pt-1">
      <Block className="h-10 w-32 rounded-xl" />
      <SoftBlock className="h-10 w-28 rounded-xl" />
    </div>
  </div>
);

/** Chart skeleton — axis + bars area (analytics sections). */
export const ChartSkeleton: React.FC<{ bars?: number; className?: string }> = ({
  bars = 10,
  className = "",
}) => (
  <div className={`admin-surface rounded-[20px] p-5 ${className}`} aria-hidden="true">
    <div className="flex items-center justify-between mb-5">
      <Block className="h-4 w-40" />
      <SoftBlock className="h-3 w-20" />
    </div>
    <div className="flex items-end gap-2 h-40">
      {Array.from({ length: bars }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className="admin-skeleton-soft disha-shimmer flex-1 rounded-t-lg"
          style={{ height: `${38 + ((idx * 37) % 58)}%` }}
        />
      ))}
    </div>
    <div className="flex gap-2 mt-3">
      {Array.from({ length: bars }).map((_, idx) => (
        <Block key={idx} className="h-2 flex-1" />
      ))}
    </div>
  </div>
);

/** Tree/list skeleton — syllabus style indented rows. */
export const TreeSkeleton: React.FC<{ groups?: number; rowsPerGroup?: number }> = ({
  groups = 3,
  rowsPerGroup = 3,
}) => (
  <div className="space-y-6" aria-hidden="true">
    {Array.from({ length: groups }).map((_, g) => (
      <div key={g} className="space-y-2.5">
        <div className="flex items-center gap-3">
          <Block className="w-8 h-8 rounded-lg" />
          <Block className="h-4 w-48 max-w-[55%]" />
          <SoftBlock className="h-3 w-14 rounded-full" />
        </div>
        {Array.from({ length: rowsPerGroup }).map((_, r) => (
          <div key={r} className="ml-6 sm:ml-11 flex items-center gap-3 admin-surface rounded-xl px-3.5 py-3">
            <SoftBlock className="h-3.5 flex-1 max-w-[240px]" />
            <Block className="h-6 w-16 rounded-lg" />
          </div>
        ))}
      </div>
    ))}
  </div>
);

/** Drawer skeleton — slide-over detail panels (user profile etc.). */
export const DrawerSkeleton: React.FC = () => (
  <div className="space-y-5 p-5" aria-hidden="true">
    <div className="flex items-center gap-3.5">
      <Block className="w-14 h-14 rounded-2xl" />
      <div className="space-y-2 flex-1">
        <Block className="h-4 w-3/4" />
        <SoftBlock className="h-3 w-1/2" />
      </div>
    </div>
    <div className="grid grid-cols-2 gap-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="admin-subtle rounded-2xl p-3.5 space-y-2">
          <SoftBlock className="h-2.5 w-16" />
          <Block className="h-5 w-20" />
        </div>
      ))}
    </div>
    <div className="space-y-2.5 pt-1">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <Block className="w-8 h-8 rounded-lg shrink-0" />
          <div className="space-y-1.5 flex-1">
            <Block className="h-3 w-2/5" />
            <SoftBlock className="h-2.5 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

/**
 * Full page-shell skeleton — mirrors the admin shell (toolbar + content)
 * so lazy pillar loads don't shift layout when content arrives.
 */
export const PageShellSkeleton: React.FC<{ title?: string }> = ({ title }) => (
  <div className="space-y-5" aria-hidden="true">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-2">
        <Block className="h-6 w-52 max-w-[60vw] rounded-lg" />
        <SoftBlock className="h-3 w-72 max-w-[80vw]" />
      </div>
      <div className="flex gap-2">
        <Block className="h-9 w-24 rounded-xl" />
        <Block className="h-9 w-9 rounded-xl" />
      </div>
    </div>
    {title ? <span className="sr-only">{title}</span> : null}
    <StatMetricsSkeleton count={4} />
    <CardGridSkeleton count={4} cols={2} />
  </div>
);

export type AdminSectionSkeletonType =
  | "metrics"
  | "list"
  | "table"
  | "cards"
  | "page"
  | "form"
  | "chart"
  | "tree"
  | "drawer";

/**
 * Universal Section Skeleton for lazy-loaded admin panels.
 * `type="page"` mirrors the full admin shell; others mirror their content.
 */
export const AdminSectionLoader: React.FC<{
  type?: AdminSectionSkeletonType;
  title?: string;
}> = ({ type = "list", title }) => {
  return (
    <div className="space-y-4 p-1" role="status" aria-live="polite" aria-busy="true" aria-label={title || "Loading"}>
      {title && type !== "page" && (
        <div className="flex items-center gap-3">
          <Block className="h-6 w-48 rounded-xl" />
          <span className="sr-only">{title}</span>
        </div>
      )}
      {type === "metrics" && <StatMetricsSkeleton count={4} />}
      {type === "cards" && <CardGridSkeleton count={4} cols={2} />}
      {type === "table" && <TableSkeleton rows={5} cols={4} />}
      {type === "form" && <FormFieldsSkeleton fields={4} />}
      {type === "chart" && <ChartSkeleton bars={10} />}
      {type === "tree" && <TreeSkeleton groups={3} rowsPerGroup={3} />}
      {type === "drawer" && <DrawerSkeleton />}
      {type === "page" && <PageShellSkeleton title={title} />}
      {type === "list" && <ListRowSkeleton count={5} />}
    </div>
  );
};

/**
 * Top progress bar — refresh/filter feedback without blanking current content.
 * Supports determinate `progress` (0..100) via compositor-only scaleX transform.
 */
export const AdminTopProgressBar: React.FC<{
  active?: boolean;
  progress?: number;
  label?: string;
}> = ({ active = true, progress, label = "Refreshing content" }) => {
  if (!active) return null;
  const isDeterminate = typeof progress === "number" && Number.isFinite(progress);
  const clamped = isDeterminate ? Math.max(0, Math.min(100, progress)) : undefined;
  return (
    <div
      className="relative h-[2px] w-full overflow-hidden rounded-full bg-[#E8E5DF]"
      role="progressbar"
      aria-label={label}
      aria-busy="true"
      aria-valuemin={isDeterminate ? 0 : undefined}
      aria-valuemax={isDeterminate ? 100 : undefined}
      aria-valuenow={clamped}
    >
      {isDeterminate ? (
        <div
          className="h-full w-full origin-left rounded-full bg-[#0E5A46] transition-transform duration-300 ease-out"
          style={{ transform: `scaleX(${(clamped ?? 0) / 100})` }}
        />
      ) : (
        <div className="disha-splash-bar absolute inset-y-0 left-0 rounded-full bg-[#0E5A46]" />
      )}
    </div>
  );
};

/** Editorial tokenized empty state for admin lists/sections. */
export const AdminEmptyState: React.FC<{
  title?: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ title = "Nothing here yet", description, action, className = "" }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
    className={`admin-surface rounded-[24px] px-[22px] py-12 text-center ${className}`}
  >
    <div className="w-12 h-12 mx-auto rounded-full bg-[#F1EFEA] text-[#7D7C76] flex items-center justify-center">
      <Inbox className="w-5 h-5" strokeWidth={1.6} aria-hidden="true" />
    </div>
    <p className="mt-4 as-headline-sm text-[#111110]">{title}</p>
    {description && (
      <p className="mt-1.5 as-body-sm text-[#7D7C76] max-w-sm mx-auto leading-relaxed">{description}</p>
    )}
    {action && <div className="mt-5 flex justify-center">{action}</div>}
  </motion.div>
);
