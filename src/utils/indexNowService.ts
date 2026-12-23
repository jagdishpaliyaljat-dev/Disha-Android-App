import { SITE_CONFIG } from "../config/siteConfig";
import { supabase, isSupabaseConfigured } from "../lib/supabase";

/**
 * Notifies IndexNow (Bing, Yandex, DuckDuckGo, Seznam) of new or updated URLs
 * on dishapyq.online. Strictly fire-and-forget so UI flows never block.
 */
export async function notifyIndexNow(pathsOrUrls: string[]): Promise<boolean> {
  if (typeof window === "undefined" || !Array.isArray(pathsOrUrls) || pathsOrUrls.length === 0) {
    return false;
  }

  const origin = SITE_CONFIG.domain;
  const urls = pathsOrUrls
    .map((item) => {
      const clean = String(item || "").trim();
      if (!clean) return "";
      if (clean.startsWith("http://") || clean.startsWith("https://")) return clean;
      return `${origin}${clean.startsWith("/") ? clean : `/${clean}`}`;
    })
    .filter((u) => {
      try {
        return new URL(u).origin === new URL(origin).origin;
      } catch {
        return false;
      }
    });

  if (urls.length === 0) return false;

  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (isSupabaseConfigured()) {
      const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      if (data?.session?.access_token) {
        headers.Authorization = `Bearer ${data.session.access_token}`;
      }
    }
    const resp = await fetch("/api/indexnow", {
      method: "POST",
      headers,
      body: JSON.stringify({ urls }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}
