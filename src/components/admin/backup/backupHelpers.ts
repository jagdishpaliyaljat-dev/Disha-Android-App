export interface StoredBackup {
  backupId: string;
  filename: string;
  fileSizeBytes: number;
  createdAt: string;
  createdBy?: string;
  sourceProjectId: string;
  totalCollections: number;
  totalDocuments: number;
  totalStorageFiles?: number;
  exportStatus: string;
  integrityVerified: boolean;
  checksumSha256?: string;
}

export interface RestorePreviewData {
  valid: boolean;
  backupId: string;
  backupFilename: string;
  appName: string;
  sourceProjectId: string;
  sourceDatabaseId: string;
  destinationProjectId: string;
  destinationDatabaseId: string;
  exportTimestamp: string;
  backupVersion: string;
  totalCollections: number;
  totalDocuments: number;
  storageFileCount: number;
  totalBackupSizeBytes: number;
  integrityVerified: boolean;
  missingFilesCount: number;
  corruptedFilesCount: number;
  collectionSummary: Array<{
    name: string;
    backupDocCount: number;
    destinationDocCount: number;
    conflictingDocsCount: number;
    missingDocsCount: number;
    status: "matching" | "destination_empty" | "conflicts_detected";
  }>;
  compatibilityWarnings: string[];
  supportedRestoreModes: Array<{
    mode: string;
    label: string;
    description: string;
    safe: boolean;
  }>;
}

export interface ActiveJob {
  jobId: string;
  type: "export" | "restore";
  status: "idle" | "running" | "completed" | "completed_with_warnings" | "failed" | "cancelled";
  phase: string;
  progressPercent: number;
  totalCollections: number;
  completedCollections: number;
  totalDocuments: number;
  exportedDocuments: number;
  restoredDocuments: number;
  skippedDocuments: number;
  overwrittenDocuments: number;
  failedDocuments: number;
  storageFilesExported: number;
  storageFilesRestored: number;
  warnings: string[];
  errors: string[];
  downloadUrl?: string;
  backupFilename?: string;
  fileSizeBytes?: number;
}

export const BACKUP_HISTORY_KEY = "disha2020_backup_history_v1";

export const CORE_BACKUP_TABLES = [
  "subjects",
  "chapters",
  "topics",
  "subtopics",
  "questions",
  "pyq_folders",
  "pyq_papers",
  "live_tests",
  "question_reports",
  "banners",
  "news_articles",
  "broadcast_notifications",
  "user_direct_notifications",
  "app_settings",
  "profiles",
  "orders",
  "user_subscriptions",
  "monetization_campaigns",
];

export const BACKUP_TABLE_CONFLICT_KEY: Record<string, string> = {
  app_settings: "key",
};

export async function computeSha256Hex(text: string): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const encoded = new TextEncoder().encode(text);
      const hashBuf = await crypto.subtle.digest("SHA-256", encoded);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {}
  return `len_${text.length}`;
}

export function downloadJsonFile(filename: string, content: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
