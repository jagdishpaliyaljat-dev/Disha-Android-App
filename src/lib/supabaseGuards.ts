import { supabase } from "./supabase";

/**
 * True when a Supabase auth session with an access token is available.
 * RPCs like get_student_subscription_summary are authenticated-only — calling
 * them with the anon publishable key (session not restored yet, or expired)
 * returns 401 permission denied and cascades into fallback queries.
 *
 * Fail-open (true) only when the auth client shape is unavailable, which
 * happens in unit-test mocks that stub the supabase module incompletely;
 * in production supabase-js always exposes auth.getSession.
 */
export async function hasSupabaseSession(): Promise<boolean> {
  try {
    if (typeof supabase.auth?.getSession !== "function") return true;
    const { data } = await supabase.auth.getSession();
    return Boolean(data?.session?.access_token);
  } catch {
    return false;
  }
}

/**
 * Timestamp equality by instant, not string form. Server timestamps arrive
 * as "+00:00" offsets while local mirrors store "Z" form — a naive string
 * compare reports them "changed" on every sync and can drive refresh loops.
 */
export function sameTimestamp(a: unknown, b: unknown): boolean {
  const na = a ? String(a) : null;
  const nb = b ? String(b) : null;
  if (!na && !nb) return true;
  if (!na || !nb) return false;
  if (na === nb) return true;
  const ta = Date.parse(na);
  const tb = Date.parse(nb);
  if (Number.isFinite(ta) && Number.isFinite(tb)) return ta === tb;
  return false;
}
