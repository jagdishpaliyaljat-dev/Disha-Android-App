import React, { useEffect } from "react";
import { X, FileText, ShieldCheck } from "lucide-react";
import { toGoogleDrivePreviewUrl } from "../../services/currentAffairsService";

interface DrivePdfViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  driveUrl: string;
  title?: string;
}

/**
 * In-App View-Only Google Drive PDF Viewer.
 * Embeds `/preview` inside a controlled modal with no external download/pop-out buttons.
 */
export const DrivePdfViewerModal: React.FC<DrivePdfViewerModalProps> = ({
  isOpen,
  onClose,
  driveUrl,
  title = "Study Notes PDF",
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const previewUrl = toGoogleDrivePreviewUrl(driveUrl);

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-950/85 md:backdrop-blur-xs flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between px-4 py-3 bg-ink-900 text-white border-b border-white/10 pt-[calc(12px+env(safe-area-inset-top,0px))] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-disha-purple/25 text-disha-purple-light flex items-center justify-center shrink-0">
            <FileText size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold truncate">{title}</h2>
            <p className="text-xs text-slate-300 flex items-center gap-1">
              <ShieldCheck size={11} className="text-emerald-400" />
              <span>In-App View Only</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close PDF Viewer"
          className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer transition-colors shrink-0"
        >
          <X size={18} />
        </button>
      </header>

      {/* Embedded Preview Frame */}
      <div className="relative flex-1 bg-slate-900 overflow-hidden">
        {previewUrl ? (
          <>
            <iframe
              src={previewUrl}
              title={title}
              className="w-full h-full border-0"
              sandbox="allow-scripts allow-same-origin"
              referrerPolicy="no-referrer"
            />
            {/* Shield over Drive's top-right pop-out icon so PDF stays strictly in-app view-only */}
            <div
              className="absolute top-0 right-0 w-16 h-14 bg-transparent pointer-events-auto"
              aria-hidden="true"
            />
          </>
        ) : (
          <div className="h-full flex items-center justify-center p-6 text-center text-slate-300 text-sm">
            Invalid or unavailable Google Drive PDF link.
          </div>
        )}
      </div>
    </div>
  );
};
