/**
 * AES-256-GCM encryption at rest helper for sensitive provider secrets
 * stored in Postgres (e.g. public.admin_ai_keys.api_key).
 *
 * Ciphertext format: "enc:v1:<iv_b64url>:<ciphertext_b64url>"
 * Legacy plaintext values without the "enc:v1:" prefix are returned as-is
 * on decrypt so existing rows migrate seamlessly without downtime.
 */

const ENC_PREFIX = "enc:v1:";

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array {
  let b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4;
  if (pad === 2) b64 += "==";
  else if (pad === 3) b64 += "=";
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function getEncryptionSecret(): string {
  if (typeof Deno === "undefined") return "";
  return (
    Deno.env.get("AI_KEYS_ENCRYPTION_SECRET") ||
    Deno.env.get("KEY_ENCRYPTION_SECRET") ||
    ""
  ).trim();
}

export function isEncryptedSecret(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(ENC_PREFIX);
}

let cachedKeySecret = "";
let cachedCryptoKey: CryptoKey | null = null;

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  if (cachedCryptoKey && cachedKeySecret === secret) {
    return cachedCryptoKey;
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  const key = await crypto.subtle.importKey(
    "raw",
    digest,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"]
  );
  cachedKeySecret = secret;
  cachedCryptoKey = key;
  return key;
}

export async function encryptSecret(plaintext: string, explicitSecret?: string): Promise<string> {
  const clean = String(plaintext || "").trim();
  if (!clean || isEncryptedSecret(clean)) return clean;

  const secret = (explicitSecret ?? getEncryptionSecret()).trim();
  if (!secret) {
    return clean;
  }

  const key = await deriveAesKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(clean)
  );

  return `${ENC_PREFIX}${bytesToBase64Url(iv)}:${bytesToBase64Url(new Uint8Array(encrypted))}`;
}

export async function decryptSecret(stored: string | null | undefined, explicitSecret?: string): Promise<string> {
  const raw = String(stored || "").trim();
  if (!raw) return "";
  if (!isEncryptedSecret(raw)) return raw;

  const secret = (explicitSecret ?? getEncryptionSecret()).trim();
  if (!secret) {
    throw new Error("Encryption secret is missing; cannot decrypt stored API key");
  }

  const body = raw.slice(ENC_PREFIX.length);
  const colonIdx = body.indexOf(":");
  if (colonIdx <= 0) {
    throw new Error("Malformed encrypted secret payload");
  }

  const iv = base64UrlToBytes(body.slice(0, colonIdx));
  const cipherBytes = base64UrlToBytes(body.slice(colonIdx + 1));
  const key = await deriveAesKey(secret);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    cipherBytes as BufferSource
  );
  return new TextDecoder().decode(decrypted);
}
