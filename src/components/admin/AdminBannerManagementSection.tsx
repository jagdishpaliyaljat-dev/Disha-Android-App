import * as React from "react";
import {
  Plus,
  Edit2,
  Trash2,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  UploadCloud,
  X,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  Eye,
  EyeOff,
  Smartphone,
} from "lucide-react";
import { AppBanner } from "../../types";
import {
  fetchAllBanners,
  saveBanner,
  deleteBanner,
  compressBannerImage,
} from "../../utils/bannerStorage";
import { triggerDatabaseSavedToast, triggerAdminToast } from "../../utils/adminToast";
import { ListRowSkeleton } from "./AdminSkeletonLoaders";
import { ConfirmDialog } from "./ConfirmDialog";

export const AdminBannerManagementSection: React.FC<{ onBannerUpdated?: () => void }> = ({
  onBannerUpdated,
}) => {
  const [banners, setBanners] = React.useState<AppBanner[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [isEditing, setIsEditing] = React.useState(false);
  const [currentBanner, setCurrentBanner] = React.useState<Partial<AppBanner> | null>(null);
  const [urlInput, setUrlInput] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [compressing, setCompressing] = React.useState(false);
  const [notification, setNotification] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [deletingBanner, setDeletingBanner] = React.useState<AppBanner | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [previewIndex, setPreviewIndex] = React.useState(0);
  const [showMobilePreview, setShowMobilePreview] = React.useState(false);
  const [isOperating, setIsOperating] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const loadBanners = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await fetchAllBanners();
      setBanners(data);
    } catch (err) {
      console.warn("Banner sync failed", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  React.useEffect(() => {
    loadBanners();
  }, []);

  const handleAddNew = () => {
    setCurrentBanner({
      title: "New Featured Campaign",
      subtitle: "Join our exclusive learning program today",
      badge: "FEATURED",
      imageUrl: "",
      color: "from-disha-purple to-disha-purple-deep",
      actionLabel: "GET STARTED",
      actionTab: "home",
      isActive: true,
      order: banners.length,
    });
    setUrlInput("");
    setIsEditing(true);
  };

  const handleEdit = (banner: AppBanner) => {
    setCurrentBanner({ ...banner });
    setUrlInput(banner.imageUrl || "");
    setIsEditing(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    try {
      const compressedDataUrl = await compressBannerImage(file);
      setCurrentBanner((prev) => ({ ...prev, imageUrl: compressedDataUrl }));
      setNotification({ type: "success", message: "Image optimized and loaded." });
    } catch {
      setNotification({ type: "error", message: "Image optimization failed." });
    } finally {
      setCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    const proto = trimmed.split(":")[0].toLowerCase();
    if (!["http", "https", "data"].includes(proto)) {
      setNotification({
        type: "error",
        message: "Invalid URL. Only https://, http://, or data: URLs are allowed.",
      });
      setTimeout(() => setNotification(null), 4000);
      return;
    }
    setCurrentBanner((prev) => ({ ...prev, imageUrl: trimmed }));
    setNotification({ type: "success", message: "Remote image linked." });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBanner || !currentBanner.imageUrl) {
      setNotification({ type: "error", message: "Banner image is required." });
      return;
    }
    setSaving(true);
    try {
      await saveBanner(currentBanner as AppBanner);
      setNotification({ type: "success", message: "Banner published." });
      triggerDatabaseSavedToast({
        type: "add",
        title: "Banner Published to Supabase!",
        message:
          "Banner has been successfully published to Supabase and is now live on the student app home screen.",
        itemName: currentBanner.title,
      });
      setIsEditing(false);
      setCurrentBanner(null);
      await loadBanners();
      onBannerUpdated?.();
    } catch {
      setNotification({ type: "error", message: "Publishing failed." });
    } finally {
      setSaving(false);
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const handleToggleActive = async (banner: AppBanner) => {
    if (isOperating) return;
    setIsOperating(true);
    try {
      const updated = { ...banner, isActive: !banner.isActive };
      await saveBanner(updated);
      setBanners((prev) => prev.map((b) => (b.id === banner.id ? updated : b)));
      triggerDatabaseSavedToast({
        type: "update",
        title: "Banner Status Updated!",
        message: `Status of banner "${banner.title}" has been updated live in Supabase.`,
        itemName: banner.title,
      });
      onBannerUpdated?.();
    } catch (err) {
      console.error(err);
    } finally {
      setIsOperating(false);
    }
  };

  const handleMoveOrder = async (banner: AppBanner, direction: "up" | "down") => {
    if (isOperating) return;
    setIsOperating(true);
    const sorted = [...banners].sort((a, b) => (a.order || 0) - (b.order || 0));
    const idx = sorted.findIndex((b) => b.id === banner.id);
    if (idx === -1) {
      setIsOperating(false);
      return;
    }
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sorted.length) {
      setIsOperating(false);
      return;
    }
    const other = sorted[targetIdx];
    try {
      await Promise.all([
        saveBanner({ ...banner, order: other.order ?? targetIdx }),
        saveBanner({ ...other, order: banner.order ?? idx }),
      ]);
      await loadBanners();
      onBannerUpdated?.();
    } catch (err) {
      console.warn(err);
    } finally {
      setIsOperating(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingBanner) return;
    setIsDeleting(true);
    try {
      await deleteBanner(deletingBanner.id);
      setBanners((prev) => prev.filter((b) => b.id !== deletingBanner.id));
      triggerAdminToast(
        "delete",
        "Banner Removed from Supabase",
        `Banner "${deletingBanner.title}" has been removed from Supabase and is immediately removed from the student app.`
      );
      setDeletingBanner(null);
      onBannerUpdated?.();
    } catch {
      setNotification({ type: "error", message: "Deletion failed." });
    } finally {
      setIsDeleting(false);
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const sortedBanners = React.useMemo(
    () => [...banners].sort((a, b) => (a.order || 0) - (b.order || 0)),
    [banners]
  );

  const activeBanners = React.useMemo(
    () => sortedBanners.filter((b) => b.isActive),
    [sortedBanners]
  );

  const renderPreviewCard = () => (
    <div className="bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Smartphone className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
          <span className="text-xs font-black text-slate-900 dark:text-white">Live App Preview</span>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[10px] font-black">
          {activeBanners.length} Live
        </span>
      </div>

      <div className="relative aspect-[2/1] rounded-xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-ink-600 group">
        {activeBanners.length > 0 ? (
          (() => {
            const safePreviewIndex = previewIndex < activeBanners.length ? previewIndex : 0;
            const previewBanner = activeBanners[safePreviewIndex];
            return (
              <>
                <img
                  src={previewBanner?.imageUrl}
                  alt={previewBanner?.title || "Banner preview"}
                  width={800}
                  height={400}
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent p-3.5 flex flex-col justify-end">
                  {previewBanner?.badge && (
                    <span className="self-start px-2 py-0.5 rounded bg-amber-400 text-[9px] font-black text-slate-900 mb-1.5 uppercase">
                      {previewBanner.badge}
                    </span>
                  )}
                  <h4 className="text-white font-bold text-sm leading-tight truncate">
                    {previewBanner?.title}
                  </h4>
                  {previewBanner?.subtitle && (
                    <p className="text-white/75 text-[10px] font-medium mt-0.5 truncate">
                      {previewBanner.subtitle}
                    </p>
                  )}
                </div>
                <div className="absolute bottom-2.5 right-3 flex gap-1">
                  {activeBanners.map((_, i) => (
                    <div
                      key={i}
                      className={`h-1 rounded-full transition-ui ${
                        i === safePreviewIndex ? "w-4 bg-white" : "w-1.5 bg-white/40"
                      }`}
                    />
                  ))}
                </div>
                {activeBanners.length > 1 && (
                  <button
                    type="button"
                    aria-label="Next preview slide"
                    onClick={() => setPreviewIndex((safePreviewIndex + 1) % activeBanners.length)}
                    className="absolute inset-y-0 right-0 w-10 flex items-center justify-center bg-black/20 hover:bg-black/35 text-white transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </>
            );
          })()
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs gap-1">
            <ImageIcon className="w-5 h-5 opacity-60" />
            <span>No active slides</span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
        <span>Home Carousel</span>
        <span className="font-bold text-emerald-600 dark:text-emerald-400">Cloud Synced</span>
      </div>
    </div>
  );

  return (
    <div className="space-y-4 pb-12">
      {/* Minimal Header */}
      <div className="bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
            <ImageIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
                App Banners
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-black shrink-0">
                {activeBanners.length} Active
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Home screen promotional slides ({banners.length} total)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowMobilePreview((v) => !v)}
            className="lg:hidden h-9 px-3 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            {showMobilePreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>Preview</span>
          </button>

          <button
            type="button"
            onClick={() => loadBanners(true)}
            disabled={refreshing}
            aria-label="Refresh banners"
            className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 hover:border-disha-purple flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-disha-purple" : ""}`} />
          </button>

          {!isEditing && (
            <button
              type="button"
              onClick={handleAddNew}
              className="h-9 px-3.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-ui"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Slide</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {notification && (
        <div
          className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
            notification.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-800 dark:text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="text-xs font-bold">{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Collapsible Mobile Live Preview */}
      {showMobilePreview && <div className="lg:hidden">{renderPreviewCard()}</div>}

      {/* Responsive Workspace: Main Area first on mobile, Preview side-card on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8">
          {isEditing ? (
            <div className="bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-ink-600 pb-3">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    {currentBanner?.id ? "Edit Slide" : "Create Slide"}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Recommended 2:1 landscape artwork (800×400)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  aria-label="Close slide editor"
                  className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-4">
                {/* Image Upload & URL */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Banner Image
                    </label>
                    {compressing && (
                      <span className="text-[11px] font-bold text-disha-purple dark:text-disha-purple-light animate-pulse">
                        Optimizing...
                      </span>
                    )}
                  </div>

                  <div className="relative aspect-[2.4/1] rounded-xl border-2 border-dashed border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 flex flex-col items-center justify-center overflow-hidden group">
                    {currentBanner?.imageUrl ? (
                      <>
                        <img
                          src={currentBanner.imageUrl}
                          alt={currentBanner.title || "Uploaded banner preview"}
                          width={800}
                          height={333}
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/45 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="h-8 px-3 bg-white text-slate-900 rounded-lg font-bold text-xs cursor-pointer"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={() => setCurrentBanner((p) => ({ ...p, imageUrl: "" }))}
                            className="h-8 px-3 bg-rose-600 text-white rounded-lg font-bold text-xs cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-center space-y-1.5 p-4 cursor-pointer"
                      >
                        <UploadCloud className="w-7 h-7 text-slate-400 mx-auto" />
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                          Tap to upload image
                        </p>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-10 px-4 bg-slate-900 dark:bg-ink-700 text-white rounded-xl font-bold text-xs cursor-pointer shrink-0"
                    >
                      Upload File
                    </button>
                    <div className="flex flex-1 gap-2 min-w-0">
                      <input
                        type="url"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="Or paste image URL (https://...)"
                        className="flex-1 min-w-0 px-3 h-10 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                      />
                      <button
                        type="button"
                        onClick={handleApplyUrl}
                        className="h-10 px-3.5 bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light hover:bg-disha-purple hover:text-white rounded-xl font-bold text-xs transition-colors cursor-pointer shrink-0"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                </div>

                {/* Meta Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      Title
                    </label>
                    <input
                      type="text"
                      value={currentBanner?.title || ""}
                      onChange={(e) => setCurrentBanner((p) => ({ ...p, title: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      Subtitle
                    </label>
                    <input
                      type="text"
                      value={currentBanner?.subtitle || ""}
                      onChange={(e) => setCurrentBanner((p) => ({ ...p, subtitle: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      Badge
                    </label>
                    <input
                      type="text"
                      value={currentBanner?.badge || ""}
                      onChange={(e) => setCurrentBanner((p) => ({ ...p, badge: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      Button Label
                    </label>
                    <input
                      type="text"
                      value={currentBanner?.actionLabel || ""}
                      onChange={(e) =>
                        setCurrentBanner((p) => ({ ...p, actionLabel: e.target.value }))
                      }
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>
                </div>

                {/* Active Toggle */}
                <div className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-ink-900 rounded-xl border border-slate-200 dark:border-ink-600">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Visible in Student App
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Show this banner in the home carousel
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Toggle banner active status"
                    onClick={() => setCurrentBanner((p) => ({ ...p, isActive: !p?.isActive }))}
                    className={`w-11 h-6 rounded-full p-1 transition-colors cursor-pointer ${
                      currentBanner?.isActive ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                        currentBanner?.isActive ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="flex-1 h-10 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || compressing}
                    className="flex-[2] h-10 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl font-bold text-xs disabled:opacity-50 transition-ui cursor-pointer"
                  >
                    {saving ? "Publishing..." : "Publish Slide"}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-ink-600 flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Slides ({banners.length})
                </h3>
                <span className="text-[11px] font-semibold text-slate-400">
                  Tap arrows to reorder
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-ink-600/60">
                {loading ? (
                  <div className="p-4">
                    <ListRowSkeleton count={4} />
                  </div>
                ) : sortedBanners.length === 0 ? (
                  <div className="py-14 px-4 text-center space-y-2.5">
                    <ImageIcon className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      No banners created yet
                    </p>
                    <button
                      type="button"
                      onClick={handleAddNew}
                      className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-disha-purple text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create First Slide</span>
                    </button>
                  </div>
                ) : (
                  sortedBanners.map((banner, i) => (
                    <div
                      key={banner.id}
                      className={`p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        banner.isActive
                          ? "hover:bg-slate-50/70 dark:hover:bg-ink-700/35"
                          : "opacity-65 bg-slate-50/50 dark:bg-ink-900/40"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-20 sm:w-24 aspect-[2/1] rounded-xl overflow-hidden bg-slate-100 dark:bg-ink-900 shrink-0 border border-slate-200 dark:border-ink-600">
                          <img
                            src={banner.imageUrl}
                            alt={banner.title || "Campaign banner thumbnail"}
                            width={96}
                            height={48}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                banner.isActive ? "bg-emerald-500" : "bg-slate-400"
                              }`}
                            />
                            <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                              {banner.title}
                            </h4>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {(banner.actionTab || "home").toUpperCase()} · Slot #{i + 1}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
                        <div className="flex items-center bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl overflow-hidden">
                          <button
                            type="button"
                            aria-label="Move banner up"
                            onClick={() => handleMoveOrder(banner, "up")}
                            disabled={i === 0 || isOperating}
                            className="p-2 text-slate-500 dark:text-slate-400 hover:text-disha-purple disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Move banner down"
                            onClick={() => handleMoveOrder(banner, "down")}
                            disabled={i === sortedBanners.length - 1 || isOperating}
                            className="p-2 border-l border-slate-200 dark:border-ink-600 text-slate-500 dark:text-slate-400 hover:text-disha-purple disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(banner)}
                            disabled={isOperating}
                            className={`h-8 px-2.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                              banner.isActive
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                : "bg-slate-100 dark:bg-ink-900 text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {banner.isActive ? "Live" : "Paused"}
                          </button>
                          <button
                            type="button"
                            aria-label="Edit banner"
                            onClick={() => handleEdit(banner)}
                            className="h-8 w-8 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light hover:bg-disha-purple hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete banner"
                            onClick={() => setDeletingBanner(banner)}
                            className="h-8 w-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Desktop Live Preview Column */}
        <div className="hidden lg:block lg:col-span-4 sticky top-20">{renderPreviewCard()}</div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(deletingBanner)}
        title="Delete Banner"
        message={`Are you sure you want to delete "${deletingBanner?.title || ""}"? This removes it immediately from the student app.`}
        confirmText="Delete Slide"
        cancelText="Cancel"
        isDeleting={isDeleting}
        onConfirm={handleDelete}
        onClose={() => {
          if (!isDeleting) setDeletingBanner(null);
        }}
      />
    </div>
  );
};
