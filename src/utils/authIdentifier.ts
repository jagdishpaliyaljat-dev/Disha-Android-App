export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MOBILE_PATTERN = /^(?:\+?91|0)?([6-9]\d{9})$/;
export const PHONE_AUTH_DOMAIN = "phone.disha.app";

export type ParsedLoginIdentifier =
  | { kind: "email"; authEmail: string; displayValue: string }
  | { kind: "phone"; authEmail: string; displayValue: string; phone: string };

/**
 * Normalizes an Indian 10-digit mobile number (stripping spaces, dashes, +91, 91, or leading 0).
 */
export function normalizeIndianMobile(raw?: string | null): string | null {
  if (!raw) return null;
  const compact = String(raw).trim().replace(/[\s()-]/g, "");
  const match = compact.match(MOBILE_PATTERN);
  return match ? match[1] : null;
}

/**
 * Returns true if the email is an internal synthetic address created for mobile-only accounts.
 */
export function isSyntheticPhoneEmail(email?: string | null): boolean {
  if (!email) return false;
  return String(email).trim().toLowerCase().endsWith(`@${PHONE_AUTH_DOMAIN}`);
}

/**
 * Converts a synthetic `@phone.disha.app` identifier back to its 10-digit display number.
 */
export function formatIdentifierForDisplay(raw?: string | null): string {
  const trimmed = String(raw || "").trim();
  const suffix = `@${PHONE_AUTH_DOMAIN}`;
  if (trimmed.toLowerCase().endsWith(suffix)) {
    return trimmed.slice(0, -suffix.length);
  }
  return trimmed;
}

/**
 * Parses either a valid email address or a 10-digit Indian mobile number into a canonical auth descriptor.
 */
export function parseLoginIdentifier(raw: string): ParsedLoginIdentifier | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (EMAIL_PATTERN.test(trimmed)) {
    return { kind: "email", authEmail: trimmed, displayValue: trimmed };
  }
  const phone = normalizeIndianMobile(trimmed);
  if (phone) {
    return {
      kind: "phone",
      authEmail: `${phone}@${PHONE_AUTH_DOMAIN}`,
      displayValue: phone,
      phone,
    };
  }
  return null;
}
