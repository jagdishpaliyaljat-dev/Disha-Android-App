import { supabase } from "../lib/supabase";

export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  let finalUrl = url;
  if (typeof window === "undefined" && url.startsWith("/")) {
    // Server/SSR side: resolve relative URLs against the configured public
    // origin instead of a hardcoded localhost (which cannot be whitelisted).
    const base = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://dishapyq.online").replace(/\/$/, "");
    finalUrl = `${base}${url}`;
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };

  if (!headers["Authorization"] && !headers["authorization"]) {
    let sessionTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      const sessionRes = await Promise.race([
        supabase.auth.getSession(),
        new Promise<null>((resolve) => {
          sessionTimer = setTimeout(() => resolve(null), 2500);
        }),
      ]);
      const token = sessionRes?.data?.session?.access_token;
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    } catch (_) {
      // Proceed without Authorization header if session lookup fails or times out
    } finally {
      if (sessionTimer !== null) clearTimeout(sessionTimer);
    }
  }

  return fetch(finalUrl, {
    ...options,
    headers,
  });
}
