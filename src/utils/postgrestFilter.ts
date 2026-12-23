/**
 * Safe builders for PostgREST `or()` ilike search filters.
 *
 * Raw interpolation of user search terms into or=(...) breaks PostgREST
 * parsing ("failed to parse filter") whenever the term contains commas or
 * parentheses, and lets %/_ act as unintended LIKE wildcards. These helpers
 * trim the term, escape LIKE wildcards + quotes/backslash, and wrap every
 * value in double quotes so commas/parens stay literal inside the value.
 * Returns null for blank terms / no valid columns so callers skip .or().
 */

const VALID_COLUMN_RE = /^[a-z_][a-z0-9_]*$/i;

export function escapeIlikeTerm(term: string): string {
  return term
    .trim()
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .replace(/\*/g, "\\*")
    .replace(/"/g, '\\"');
}

export function buildIlikeOrFilter(columns: string[], term: string): string | null {
  const trimmed = term.trim();
  if (!trimmed) return null;
  const safeColumns = columns.filter((c) => VALID_COLUMN_RE.test(c));
  if (safeColumns.length === 0) return null;
  const pattern = `%${escapeIlikeTerm(trimmed)}%`;
  return safeColumns.map((c) => `${c}.ilike."${pattern}"`).join(",");
}
