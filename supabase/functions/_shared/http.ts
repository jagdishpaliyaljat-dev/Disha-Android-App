/**
 * Shared HTTP, CORS, and admin allowlist helpers for Supabase Edge Functions.
 */
export const FALLBACK_ADMIN_EMAILS: readonly string[] = [
  "jagdishpaliyaljat@gmail.com",
  "jagdishpaliyaljat2003@gmail.com",
  "zdpaliyal@gmail.com",
  "kamleshchoudhary96022@gmail.com",
  "disha2020prep@gmail.com",
];

export function getAdminEmailAllowlist(extraEnvEmails?: string): Set<string> {
  const emails = new Set(FALLBACK_ADMIN_EMAILS.map((e) => e.toLowerCase()));
  if (extraEnvEmails) {
    for (const part of extraEnvEmails.split(",")) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) emails.add(cleaned);
    }
  }
  return emails;
}

export function isFallbackAdminEmail(email: string | null | undefined, extraEnvEmails?: string): boolean {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) return false;
  return getAdminEmailAllowlist(extraEnvEmails).has(normalized);
}

export const DEFAULT_ALLOWED_ORIGINS: readonly string[] = [
  "https://dishapyq.online",
  "https://www.dishapyq.online",
  "https://app.dishapyq.online",
  "https://localhost",
  "http://localhost",
  "http://localhost:5173",
  "http://localhost:3000",
  "capacitor://localhost",
];

const VERCEL_PREVIEW_RE =
  /^https:\/\/disha-pyq(-[a-z0-9-]+)?-zdpaliyal-9598s-projects\.vercel\.app$/i;

export function resolveDefaultOrigin(fallback = "https://dishapyq.online"): string {
  const raw =
    (typeof Deno !== "undefined" ? Deno.env.get("APP_URL") || Deno.env.get("SITE_URL") : "") || "";
  try {
    if (raw) {
      const u = new URL(raw.includes("://") ? raw : `https://${raw}`);
      if (u.protocol === "https:") return u.origin;
    }
  } catch {
    // Ignore malformed APP_URL/SITE_URL
  }
  return fallback;
}

export interface CorsOptions {
  allowedOrigins?: readonly string[];
  defaultOrigin?: string;
  allowHeaders?: string;
  allowMethods?: string;
  allowVercelPreview?: boolean;
  allowSubdomains?: boolean;
  allowLocalhostPorts?: boolean;
}

export function buildCorsHeaders(
  origin: string | null,
  options: CorsOptions = {}
): Record<string, string> {
  const defaultOrigin = options.defaultOrigin || resolveDefaultOrigin();
  const baseList = options.allowedOrigins || DEFAULT_ALLOWED_ORIGINS;
  const allowed = baseList.includes(defaultOrigin) ? baseList : [defaultOrigin, ...baseList];

  let allowOrigin = allowed[0];
  if (origin) {
    if (allowed.includes(origin)) {
      allowOrigin = origin;
    } else if (options.allowVercelPreview && VERCEL_PREVIEW_RE.test(origin)) {
      allowOrigin = origin;
    } else if (options.allowSubdomains || options.allowLocalhostPorts) {
      try {
        const u = new URL(origin);
        const host = u.hostname.toLowerCase();
        if (
          options.allowLocalhostPorts &&
          (u.protocol === "http:" || u.protocol === "https:") &&
          (host === "localhost" || host === "127.0.0.1")
        ) {
          allowOrigin = origin;
        } else if (
          options.allowSubdomains &&
          u.protocol === "https:" &&
          (host === "dishapyq.online" || host.endsWith(".dishapyq.online"))
        ) {
          allowOrigin = origin;
        }
      } catch {
        // Invalid origin string; fall back to default
      }
    }
  }

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers":
      options.allowHeaders || "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": options.allowMethods || "POST, OPTIONS",
    "Vary": "Origin",
  };
}

export function jsonResponse(
  payload: unknown,
  status: number,
  cors: Record<string, string>,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, "Content-Type": "application/json", ...extraHeaders },
  });
}

export async function constantTimeEqualsSha256(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) diff |= bytesA[i] ^ bytesB[i];
  return diff === 0;
}
