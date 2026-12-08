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

  // Attach verified Supabase Auth JWT token for backend Authorization
  if (!headers["Authorization"] && !headers["authorization"]) {
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    } catch (_) {}
  }

  return fetch(finalUrl, {
    ...options,
    headers,
  });
}
