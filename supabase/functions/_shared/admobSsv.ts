/**
 * Google AdMob Server-Side Verification (SSV) helper.
 *
 * Implements Google's ECDSA-SHA256 verification protocol:
 * https://developers.google.com/admob/android/ssv
 */

const ADMOB_VERIFIER_KEYS_URL = "https://www.gstatic.com/admob/reward/verifier-keys.json";
const KEY_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const KEY_FETCH_TIMEOUT_MS = 8_000;

interface AdMobVerifierKey {
  keyId: number;
  pem?: string;
  base64?: string;
}

export interface ParsedSsvCallback {
  transactionId: string;
  userId: string;
  customData: string;
  adUnit: string;
  rewardAmount: number;
  rewardItem: string;
  timestampMs: number | null;
  keyId: string;
  signature: string;
  signedMessage: string;
}

let cachedKeys: Map<string, string> | null = null;
let cachedKeysAt = 0;

function base64UrlDecode(input: string): Uint8Array {
  let b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4;
  if (pad === 2) b64 += "==";
  else if (pad === 3) b64 += "=";
  else if (pad === 1) throw new Error("Invalid base64url length");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function spkiPemOrBase64ToBytes(keyMaterial: string): Uint8Array {
  const cleaned = keyMaterial
    .replace(/-----BEGIN PUBLIC KEY-----/g, "")
    .replace(/-----END PUBLIC KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Converts an ASN.1 DER-encoded ECDSA signature to raw IEEE P1363 (r || s)
 * format required by Web Crypto `crypto.subtle.verify`.
 */
export function derSignatureToP1363(der: Uint8Array, coordinateSize = 32): Uint8Array {
  if (der.length < 8 || der[0] !== 0x30) {
    throw new Error("Invalid DER signature header");
  }
  let offset = 2;
  if ((der[1] & 0x80) !== 0) {
    const lenBytes = der[1] & 0x7f;
    if (lenBytes === 0 || lenBytes > 2 || offset + lenBytes > der.length) {
      throw new Error("Invalid DER length encoding");
    }
    offset = 2 + lenBytes;
  }

  const readInteger = (): Uint8Array => {
    if (offset >= der.length || der[offset] !== 0x02) {
      throw new Error("Invalid DER integer tag");
    }
    offset += 1;
    if (offset >= der.length) throw new Error("Truncated DER integer length");
    const len = der[offset++];
    if (offset + len > der.length || len <= 0) {
      throw new Error("Invalid DER integer bounds");
    }
    let slice = der.slice(offset, offset + len);
    offset += len;
    // Strip leading zero padding byte if present for positive sign bit.
    while (slice.length > 0 && slice[0] === 0x00 && slice.length > coordinateSize) {
      slice = slice.slice(1);
    }
    if (slice.length > coordinateSize) {
      throw new Error("DER integer exceeds coordinate size");
    }
    const out = new Uint8Array(coordinateSize);
    out.set(slice, coordinateSize - slice.length);
    return out;
  };

  const r = readInteger();
  const s = readInteger();
  if (offset !== der.length) {
    throw new Error("Trailing bytes in DER signature");
  }
  const p1363 = new Uint8Array(coordinateSize * 2);
  p1363.set(r, 0);
  p1363.set(s, coordinateSize);
  return p1363;
}

/**
 * Extracts the exact signed substring (everything before the last `&signature=`)
 * directly from the raw URL query string (without WHATWG re-encoding) and
 * structured fields from an AdMob SSV callback URL.
 */
export function parseAdMobSsvUrl(rawUrl: string): ParsedSsvCallback | null {
  const qIdx = rawUrl.indexOf("?");
  if (qIdx < 0) return null;
  const hashIdx = rawUrl.indexOf("#", qIdx);
  const rawQuery = hashIdx >= 0 ? rawUrl.slice(qIdx + 1, hashIdx) : rawUrl.slice(qIdx + 1);
  if (!rawQuery) return null;

  const sigMarkerIdx = rawQuery.lastIndexOf("&signature=");
  if (sigMarkerIdx <= 0) return null;

  const signedMessage = rawQuery.slice(0, sigMarkerIdx);
  const params = new URLSearchParams(rawQuery);
  const transactionId = (params.get("transaction_id") || "").trim();
  const keyId = (params.get("key_id") || "").trim();
  const signature = (params.get("signature") || "").trim();

  if (!transactionId || !keyId || !signature) return null;

  const rawTimestamp = Number(params.get("timestamp") || "");
  const timestampMs = Number.isFinite(rawTimestamp) && rawTimestamp > 0 ? rawTimestamp : null;
  const rawAmount = Number(params.get("reward_amount") || "0");

  return {
    transactionId: transactionId.slice(0, 160),
    userId: (params.get("user_id") || "").trim().slice(0, 128),
    customData: (params.get("custom_data") || "").trim().slice(0, 160),
    adUnit: (params.get("ad_unit") || "").trim().slice(0, 160),
    rewardAmount: Number.isFinite(rawAmount) ? Math.max(0, Math.floor(rawAmount)) : 0,
    rewardItem: (params.get("reward_item") || "").trim().slice(0, 80),
    timestampMs,
    keyId,
    signature,
    signedMessage,
  };
}

export async function fetchAdMobVerifierKeys(forceRefresh = false): Promise<Map<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedKeys && now - cachedKeysAt < KEY_CACHE_TTL_MS) {
    return cachedKeys;
  }
  const res = await fetch(ADMOB_VERIFIER_KEYS_URL, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(KEY_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`AdMob verifier keys fetch failed with HTTP ${res.status}`);
  }
  const json = (await res.json()) as { keys?: AdMobVerifierKey[] };
  const map = new Map<string, string>();
  for (const entry of json?.keys || []) {
    const id = String(entry?.keyId ?? "").trim();
    const material = (entry?.pem || entry?.base64 || "").trim();
    if (id && material) {
      map.set(id, material);
    }
  }
  if (map.size === 0) {
    throw new Error("AdMob verifier keys response was empty");
  }
  cachedKeys = map;
  cachedKeysAt = now;
  return map;
}

export async function verifyAdMobSsvSignature(
  callback: ParsedSsvCallback,
  keyLookup?: (keyId: string) => Promise<string | null>
): Promise<{ valid: boolean; reason?: string }> {
  try {
    let keyMaterial: string | null = null;
    if (keyLookup) {
      keyMaterial = await keyLookup(callback.keyId);
    } else {
      const keys = await fetchAdMobVerifierKeys(false);
      keyMaterial = keys.get(callback.keyId) || null;
      if (!keyMaterial) {
        const refreshed = await fetchAdMobVerifierKeys(true);
        keyMaterial = refreshed.get(callback.keyId) || null;
      }
    }

    if (!keyMaterial) {
      return { valid: false, reason: "unknown_key_id" };
    }

    const spkiBytes = spkiPemOrBase64ToBytes(keyMaterial);
    const cryptoKey = await crypto.subtle.importKey(
      "spki",
      spkiBytes.buffer as ArrayBuffer,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );

    const sigBytes = base64UrlDecode(callback.signature);
    const p1363Sig = sigBytes.length === 64 ? sigBytes : derSignatureToP1363(sigBytes, 32);
    const messageBytes = new TextEncoder().encode(callback.signedMessage);

    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      cryptoKey,
      p1363Sig.buffer as ArrayBuffer,
      messageBytes
    );
    return valid ? { valid: true } : { valid: false, reason: "invalid_signature" };
  } catch (err) {
    return {
      valid: false,
      reason: err instanceof Error ? err.message : "verification_error",
    };
  }
}
