/**
 * Zero-cost on-device progress backup & restore helper.
 *
 * Exports/restores strictly allow-listed student study progress keys from
 * localStorage (never auth tokens, session secrets, or admin/config caches).
 */

export const LOCAL_PROGRESS_BACKUP_APP = "DishaPYQ";
export const LOCAL_PROGRESS_BACKUP_SCHEMA_VERSION = 1;
export const MAX_LOCAL_PROGRESS_BACKUP_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_PROGRESS_BACKUP_KEYS = [
  "economic_survey_progress_v2",
  "economic_survey_study_history_v2",
  "economic_survey_question_perf_v1",
  "economic_survey_attempts_log_v1",
  "economic_survey_smart_tests_v1",
  "remix_rajprep_pyq_attempts_v2",
  "disha2020_smart_test_records_v1",
  "disha2020_guest_attempts_v1",
] as const;

const ALLOWED_KEY_SET = new Set<string>(ALLOWED_PROGRESS_BACKUP_KEYS);
const ARRAY_BACKUP_KEYS = new Set<string>([
  "remix_rajprep_pyq_attempts_v2",
  "disha2020_smart_test_records_v1",
  "disha2020_guest_attempts_v1",
  "economic_survey_attempts_log_v1",
  "economic_survey_smart_tests_v1",
]);

export interface LocalProgressBackupPayload {
  app: typeof LOCAL_PROGRESS_BACKUP_APP;
  schemaVersion: typeof LOCAL_PROGRESS_BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  keyCount: number;
  data: Record<string, unknown>;
}

export function buildLocalProgressBackup(): LocalProgressBackupPayload {
  const data: Record<string, unknown> = {};
  if (typeof localStorage !== "undefined") {
    for (const key of ALLOWED_PROGRESS_BACKUP_KEYS) {
      const raw = localStorage.getItem(key);
      if (raw === null || raw === "") continue;
      try {
        data[key] = JSON.parse(raw);
      } catch {
        data[key] = raw;
      }
    }
  }
  return {
    app: LOCAL_PROGRESS_BACKUP_APP,
    schemaVersion: LOCAL_PROGRESS_BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    keyCount: Object.keys(data).length,
    data,
  };
}

export function downloadLocalProgressBackup(): { filename: string; keyCount: number } {
  const payload = buildLocalProgressBackup();
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `dishapyq_progress_backup_${stamp}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return { filename, keyCount: payload.keyCount };
}

export interface RestoreLocalProgressResult {
  ok: boolean;
  restoredKeys: string[];
  error?: string;
}

export function restoreLocalProgressBackupFromText(rawJson: string): RestoreLocalProgressResult {
  if (!rawJson || typeof rawJson !== "string") {
    return { ok: false, restoredKeys: [], error: "बैकअप फ़ाइल खाली है।" };
  }
  const byteLength =
    typeof TextEncoder !== "undefined"
      ? new TextEncoder().encode(rawJson).byteLength
      : rawJson.length * 2;
  if (byteLength > MAX_LOCAL_PROGRESS_BACKUP_BYTES) {
    return { ok: false, restoredKeys: [], error: "बैकअप फ़ाइल बहुत बड़ी है (अधिकतम 10 MB)।" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, restoredKeys: [], error: "अमान्य JSON फ़ाइल। कृपया सही DishaPYQ बैकअप फ़ाइल चुनें।" };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, restoredKeys: [], error: "अमान्य बैकअप फ़ॉर्मैट।" };
  }

  const record = parsed as Record<string, unknown>;
  if (record.app !== LOCAL_PROGRESS_BACKUP_APP || record.schemaVersion !== LOCAL_PROGRESS_BACKUP_SCHEMA_VERSION) {
    return { ok: false, restoredKeys: [], error: "यह फ़ाइल DishaPYQ प्रोग्रेस बैकअप नहीं है।" };
  }
  if (!record.data || typeof record.data !== "object" || Array.isArray(record.data)) {
    return { ok: false, restoredKeys: [], error: "बैकअप फ़ाइल में प्रोग्रेस डेटा नहीं मिला।" };
  }

  if (typeof localStorage === "undefined") {
    return { ok: false, restoredKeys: [], error: "इस डिवाइस पर लोकल स्टोरेज उपलब्ध नहीं है।" };
  }

  const data = record.data as Record<string, unknown>;
  const restoredKeys: string[] = [];

  for (const key of Object.keys(data)) {
    if (!ALLOWED_KEY_SET.has(key)) continue;
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    const val = data[key];
    if (val === undefined || typeof val === "function" || typeof val === "symbol") continue;
    let parsedVal: unknown = val;
    if (typeof val === "string") {
      try {
        parsedVal = JSON.parse(val);
      } catch {
        continue;
      }
    }
    if (ARRAY_BACKUP_KEYS.has(key) && !Array.isArray(parsedVal)) {
      continue;
    }
    try {
      const serialized = typeof val === "string" ? val : JSON.stringify(parsedVal);
      localStorage.setItem(key, serialized);
      restoredKeys.push(key);
    } catch {
      return { ok: false, restoredKeys, error: "डिवाइस स्टोरेज भर गया है या लिखने में समस्या आई।" };
    }
  }

  if (restoredKeys.length === 0) {
    return { ok: false, restoredKeys: [], error: "बैकअप फ़ाइल में कोई रिस्टोर करने योग्य प्रोग्रेस नहीं मिली।" };
  }

  return { ok: true, restoredKeys };
}
