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
  Link2,
  ExternalLink,
} from "lucide-react";
import { AppBanner } from "../../types";
import {
  fetchAllBanners,
  saveBanner,
  deleteBanner,
  compressBannerImage,
} from "../../utils/bannerStorage";
import {
  resolveBannerAction,
  normalizeBannerActionValue,
  formatBannerActionSummary,
  openBannerExternalUrl,
} from "../../utils/bannerAction";
import { NOTIFICATION_DESTINATION_GROUPS } from "../../utils/notificationDestinations";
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
  const [redirectMode, setRedirectMode] = React.useState<"internal" | "external" | "none">("internal");
  const [internalTargetInput, setInternalTargetInput] = React.useState("home");
  const [externalUrlInput, setExternalUrlInput] = React.useState("");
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

  const syncRedirectFieldsFromAction = (rawAction?: string) => {
    const resolved = resolveBannerAction(rawAction);
    if (resolved.kind === "external") {
      setRedirectMode("external");
      setExternalUrlInput(resolved.url);
      setInternalTargetInput("live_tests");
    } else if (resolved.kind === "internal_path") {
      setRedirectMode("internal");
      setInternalTargetInput(resolved.path);
      setExternalUrlInput("");
    } else if (resolved.kind === "internal_target") {
      setRedirectMode("internal");
      setInternalTargetInput(resolved.key);
      setExternalUrlInput("");
    } else {
      setRedirectMode("none");
      setInternalTargetInput("live_tests");
      setExternalUrlInput("");
    }
  };

  const handleAddNew = () => {
    setCurrentBanner({
      title: "New Featured Campaign",
      subtitle: "Join our exclusive learning program today",
      badge: "FEATURED",
      imageUrl: "",
      color: "from-disha-purple to-disha-purple-deep",
      actionLabel: "GET STARTED",
      actionTab: "live_tests",
      isActive: true,
      order: banners.length,
    });
    setUrlInput("");
    setRedirectMode("internal");
    setInternalTargetInput("live_tests");
    setExternalUrlInput("");
    setIsEditing(true);
  };

  const handleEdit = (banner: AppBanner) => {
    setCurrentBanner({ ...banner });
    setUrlInput(banner.imageUrl || "");
    syncRedirectFieldsFromAction(banner.actionTab);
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
    const lower = trimmed.toLowerCase();
    const isHttp = lower.startsWith("https://") || lower.startsWith("http://");
    const isSafeDataImage = /^data:image\/(png|jpe?g|webp|gif|avif);/i.test(trimmed);
    if (!isHttp && !isSafeDataImage) {
      setNotification({
        type: "error",
        message: "Invalid URL. Only https://, http://, or safe raster data:image/ URLs are allowed (SVG/HTML blocked).",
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

    let nextActionTab: string | undefined;
    if (redirectMode === "external") {
      const resolved = resolveBannerAction(externalUrlInput);
      if (resolved.kind === "none") {
        setNotification({
          type: "error",
          message: "Please enter a valid link (Telegram, YouTube, WhatsApp, https://..., mailto:, or tel:).",
        });
        setTimeout(() => setNotification(null), 4000);
        return;
      }
      nextActionTab = normalizeBannerActionValue(externalUrlInput);
    } else if (redirectMode === "internal") {
      const resolved = resolveBannerAction(internalTargetInput);
      if (resolved.kind === "none") {
        setNotification({
          type: "error",
          message: "Please select a valid app page/modal or enter a valid /route (e.g. /exam/reet).",
        });
        setTimeout(() => setNotification(null), 4000);
        return;
      }
      nextActionTab = normalizeBannerActionValue(internalTargetInput);
    } else {
      nextActionTab = "";
    }

    setSaving(true);
    try {
      await saveBanner({
        ...currentBanner,
        actionTab: nextActionTab || undefined,
      } as AppBanner);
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
    const sorted = [...banners].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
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
    const reordered = [...sorted];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    try {
      const updates = reordered
        .map((item, newOrder) => ({ item, newOrder }))
        .filter(({ item, newOrder }) => item.order !== newOrder)
        .map(({ item, newOrder }) => saveBanner({ ...item, order: newOrder }));
      await Promise.all(updates);
      await loadBanners();
      onBannerUpdated?.();
    } catch (err) {
      console.warn(err);
      setNotification({ type: "error", message: "Failed to reorder banners." });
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
    <div className="bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Smartphone className="w-3.5 h-3.5 text-[#0E5A46]" />
          <span className="text-xs font-black text-[#111110]">Live App Preview</span>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-[#EAF2EF] text-[#0E5A46] text-[10px] font-black">
          {activeBanners.length} Live
        </span>
      </div>

      {activeBanners.length > 0 ? (
        (() => {
          const safePreviewIndex = previewIndex < activeBanners.length ? previewIndex : 0;
          const previewBanner = activeBanners[safePreviewIndex];
          return (
            <div className="space-y-2.5">
              <div className="relative aspect-[2/1] rounded-xl overflow-hidden bg-[#111110] border-[0.75px] border-[#E8E5DF] group">
                <img
                  src={previewBanner?.imageUrl}
                  alt={previewBanner?.title || "Banner preview"}
                  width={800}
                  height={400}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-2.5 right-3 flex gap-1 bg-black/40 px-2 py-1 rounded-full">
                  {activeBanners.map((_, i) => (
                    <div
                      key={i}
                      className={`h-1 rounded-full transition-ui ${
                        i === safePreviewIndex ? "w-4 bg-white" : "w-1.5 bg-white/50"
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
              </div>
              <div className="rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] p-3 space-y-1">
                {previewBanner?.badge && (
                  <span className="inline-block px-2 py-0.5 rounded-full bg-[#FBF2E1] text-[10px] font-semibold text-[#9E6312] uppercase tracking-wider">
                    {previewBanner.badge}
                  </span>
                )}
                <h4 className="text-[#111110] font-semibold text-sm leading-tight truncate">
                  {previewBanner?.title}
                </h4>
                {previewBanner?.subtitle && (
                  <p className="text-[#7D7C76] text-[11px] font-medium truncate">
                    {previewBanner.subtitle}
                  </p>
                )}
                <p className="text-[#0E5A46] text-[11px] font-bold flex items-center gap-1 pt-0.5 truncate">
                  <Link2 className="w-3 h-3 shrink-0" />
                  <span className="truncate">{formatBannerActionSummary(previewBanner?.actionTab)}</span>
                </p>
              </div>
            </div>
          );
        })()
      ) : (
        <div className="relative aspect-[2/1] rounded-xl overflow-hidden bg-[#111110] border-[0.75px] border-[#E8E5DF] flex flex-col items-center justify-center text-[#AAA8A1] text-xs gap-1">
          <ImageIcon className="w-5 h-5 opacity-60" />
          <span>No active slides</span>
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] text-[#7D7C76] pt-1">
        <span>Home Carousel</span>
        <span className="font-bold text-[#0E5A46]">Cloud Synced</span>
      </div>
    </div>
  );

  return (
    <div className="space-y-4 pb-12">
      {/* Minimal Header */}
      <div className="bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center shrink-0">
            <ImageIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-[#111110] tracking-tight truncate">
                App Banners
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#EAF2EF] text-[#0E5A46] text-[10px] font-black shrink-0">
                {activeBanners.length} Active
              </span>
            </div>
            <p className="text-[11px] text-[#7D7C76] truncate">
              Home screen promotional slides ({banners.length} total)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowMobilePreview((v) => !v)}
            className="lg:hidden h-9 px-3 rounded-xl bg-[#F1EFEA] border-[0.75px] border-[#E8E5DF] text-xs font-bold text-[#4A4A46] flex items-center gap-1.5 cursor-pointer"
          >
            {showMobilePreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>Preview</span>
          </button>

          <button
            type="button"
            onClick={() => loadBanners(true)}
            disabled={refreshing}
            aria-label="Refresh banners"
            className="h-9 w-9 rounded-xl bg-[#F1EFEA] border-[0.75px] border-[#E8E5DF] text-[#4A4A46] hover:border-[#0E5A46] flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#0E5A46]" : ""}`} />
          </button>

          {!isEditing && (
            <button
              type="button"
              onClick={handleAddNew}
              className="h-9 px-3.5 rounded-xl bg-[#111110] hover:bg-[#111110] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-ui"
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
 ? "bg-[#EAF2EF] border-[#C9DDD5] text-[#093E30]"
 : "bg-[#FCEEEB] border-[#EBC8C0] text-[#B8422B]"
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
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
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
            <div className="bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#F1EFEA] pb-3">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-[#111110]">
                    {currentBanner?.id ? "Edit Slide" : "Create Slide"}
                  </h3>
                  <p className="text-[11px] text-[#7D7C76]">
                    Recommended 2:1 landscape artwork (800×400)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  aria-label="Close slide editor"
                  className="w-8 h-8 rounded-xl bg-[#F1EFEA] text-[#7D7C76] hover:text-[#111110] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSave} className="space-y-4">
                {/* Image Upload & URL */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#4A4A46]">
                      Banner Image
                    </label>
                    {compressing && (
                      <span className="text-[11px] font-bold text-[#0E5A46] animate-pulse">
                        Optimizing...
                      </span>
                    )}
                  </div>

                  <div className="relative aspect-[2.4/1] rounded-xl border-2 border-dashed border-[#E8E5DF] bg-[#FAF9F7] flex flex-col items-center justify-center overflow-hidden group">
                    {currentBanner?.imageUrl ? (
                      <>
                        <img
                          src={currentBanner.imageUrl}
                          alt={currentBanner.title || "Uploaded banner preview"}
                          width={800}
                          height={333}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/45 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="h-8 px-3 bg-white text-[#111110] rounded-lg font-bold text-xs cursor-pointer"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={() => setCurrentBanner((p) => ({ ...p, imageUrl: "" }))}
                            className="h-8 px-3 bg-[#B8422B] text-white rounded-lg font-bold text-xs cursor-pointer"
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
                        <UploadCloud className="w-7 h-7 text-[#AAA8A1] mx-auto" />
                        <p className="text-xs font-bold text-[#4A4A46]">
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
                      className="h-10 px-4 bg-[#111110] text-white rounded-xl font-bold text-xs cursor-pointer shrink-0"
                    >
                      Upload File
                    </button>
                    <div className="flex flex-1 gap-2 min-w-0">
                      <input
                        type="url"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="Or paste image URL (https://...)"
                        className="flex-1 min-w-0 px-3 h-10 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyUrl}
                        className="h-10 px-3.5 bg-[#EAF2EF] text-[#0E5A46] hover:bg-[#111110] hover:text-white rounded-xl font-bold text-xs transition-colors cursor-pointer shrink-0"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                </div>

                {/* Meta Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#7D7C76]">
                      Title
                    </label>
                    <input
                      type="text"
                      value={currentBanner?.title || ""}
                      onChange={(e) => setCurrentBanner((p) => ({ ...p, title: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-semibold text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#7D7C76]">
                      Subtitle
                    </label>
                    <input
                      type="text"
                      value={currentBanner?.subtitle || ""}
                      onChange={(e) => setCurrentBanner((p) => ({ ...p, subtitle: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-semibold text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#7D7C76]">
                      Badge
                    </label>
                    <input
                      type="text"
                      value={currentBanner?.badge || ""}
                      onChange={(e) => setCurrentBanner((p) => ({ ...p, badge: e.target.value }))}
                      className="w-full px-3 py-2.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-semibold text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#7D7C76]">
                      Button Label
                    </label>
                    <input
                      type="text"
                      value={currentBanner?.actionLabel || ""}
                      onChange={(e) =>
                        setCurrentBanner((p) => ({ ...p, actionLabel: e.target.value }))
                      }
                      className="w-full px-3 py-2.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-semibold text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]"
                    />
                  </div>
                </div>

                {/* Click Redirect / Landing Target */}
                <div className="p-3.5 bg-[#FAF9F7] rounded-xl border-[0.75px] border-[#E8E5DF] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-[#0E5A46]" />
                      <label className="text-xs font-bold text-[#111110]">
                        Click Redirect / Landing Target
                      </label>
                    </div>
                    <span className="text-[11px] font-semibold text-[#7D7C76]">
                      Works on banner image &amp; button
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F1EFEA] rounded-xl border-[0.75px] border-[#E8E5DF]">
                    {(
                      [
                        { id: "internal", label: "App Page" },
                        { id: "external", label: "External Link" },
                        { id: "none", label: "No Action" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRedirectMode(opt.id)}
                        className={`h-8 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          redirectMode === opt.id
                            ? "bg-[#111110] text-white"
                            : "text-[#4A4A46] hover:text-[#111110]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {redirectMode === "internal" && (
                    <div className="space-y-2">
                      <select
                        aria-label="Select internal app page or modal"
                        value={
                          internalTargetInput.startsWith("/") ? "__custom_path__" : internalTargetInput
                        }
                        onChange={(e) => {
                          if (e.target.value === "__custom_path__") {
                            if (!internalTargetInput.startsWith("/")) {
                              setInternalTargetInput("/");
                            }
                          } else {
                            setInternalTargetInput(e.target.value);
                          }
                        }}
                        className="w-full px-3 h-10 bg-white border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-semibold text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]"
                      >
                        {NOTIFICATION_DESTINATION_GROUPS.map((group) => (
                          <optgroup key={group.label} label={group.label}>
                            {group.items.map((item) => (
                              <option key={item.key} value={item.key}>
                                {item.label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                        <option value="__custom_path__">Custom App Route (/path)</option>
                      </select>

                      <input
                        type="text"
                        value={internalTargetInput}
                        onChange={(e) => setInternalTargetInput(e.target.value)}
                        placeholder="Or enter app route like /exam/reet or /news/slug"
                        className="w-full px-3 h-9 bg-white border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]"
                      />

                      {internalTargetInput.trim() && (
                        <p
                          className={`text-[11px] font-semibold ${
                            resolveBannerAction(internalTargetInput).kind !== "none"
                              ? "text-[#0E5A46]"
                              : "text-[#B8422B]"
                          }`}
                        >
                          {resolveBannerAction(internalTargetInput).kind !== "none"
                            ? `Lands on: ${formatBannerActionSummary(internalTargetInput)}`
                            : "Invalid app page or route."}
                        </p>
                      )}
                    </div>
                  )}

                  {redirectMode === "external" && (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={externalUrlInput}
                          onChange={(e) => setExternalUrlInput(e.target.value)}
                          placeholder="https://t.me/... , https://youtu.be/... , or any link"
                          className="flex-1 min-w-0 px-3 h-10 bg-white border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]"
                        />
                        <button
                          type="button"
                          onClick={() => openBannerExternalUrl(externalUrlInput)}
                          disabled={resolveBannerAction(externalUrlInput).kind !== "external"}
                          className="h-10 px-3 bg-[#EAF2EF] text-[#0E5A46] hover:bg-[#111110] hover:text-white disabled:opacity-40 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Test</span>
                        </button>
                      </div>
                      {externalUrlInput.trim() && (
                        <p
                          className={`text-[11px] font-semibold ${
                            resolveBannerAction(externalUrlInput).kind !== "none"
                              ? "text-[#0E5A46]"
                              : "text-[#B8422B]"
                          }`}
                        >
                          {resolveBannerAction(externalUrlInput).kind !== "none"
                            ? `Will open: ${formatBannerActionSummary(externalUrlInput)}`
                            : "Enter a valid URL (e.g. t.me/channel, youtube.com/..., https://..., mailto:, tel:)."}
                        </p>
                      )}
                    </div>
                  )}

                  {redirectMode === "none" && (
                    <p className="text-[11px] text-[#7D7C76]">
                      Tapping this banner will do nothing (display-only slide).
                    </p>
                  )}
                </div>

                {/* Active Toggle */}
                <div className="flex items-center justify-between p-3.5 bg-[#FAF9F7] rounded-xl border-[0.75px] border-[#E8E5DF]">
                  <div>
                    <p className="text-xs font-bold text-[#111110]">
                      Visible in Student App
                    </p>
                    <p className="text-[11px] text-[#7D7C76]">
                      Show this banner in the home carousel
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Toggle banner active status"
                    onClick={() => setCurrentBanner((p) => ({ ...p, isActive: !p?.isActive }))}
                    className={`w-11 h-6 rounded-full p-1 transition-colors cursor-pointer ${
 currentBanner?.isActive ? "bg-[#1F8A68]" : "bg-[#E6E3DC]"
 }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-white transition-transform ${
 currentBanner?.isActive ? "translate-x-5" : "translate-x-0"
 }`}
                    />
                  </button>
                </div>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="flex-1 h-10 bg-[#F1EFEA] border-[0.75px] border-[#E8E5DF] text-[#4A4A46] rounded-xl font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || compressing}
                    className="flex-[2] h-10 bg-[#111110] hover:bg-[#111110] text-white rounded-xl font-bold text-xs disabled:opacity-50 transition-ui cursor-pointer"
                  >
                    {saving ? "Publishing..." : "Publish Slide"}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#F1EFEA] flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-[#7D7C76]">
                  Slides ({banners.length})
                </h3>
                <span className="text-[11px] font-semibold text-[#AAA8A1]">
                  Tap arrows to reorder
                </span>
              </div>

              <div className="divide-y divide-[#F1EFEA]">
                {loading ? (
                  <div className="p-4">
                    <ListRowSkeleton count={4} />
                  </div>
                ) : sortedBanners.length === 0 ? (
                  <div className="py-14 px-4 text-center space-y-2.5">
                    <ImageIcon className="w-9 h-9 text-[#E6E3DC] mx-auto" />
                    <p className="text-xs font-bold text-[#7D7C76]">
                      No banners created yet
                    </p>
                    <button
                      type="button"
                      onClick={handleAddNew}
                      className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-[#111110] text-white text-xs font-bold cursor-pointer"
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
 ? "hover:bg-[#FAF9F7]/70"
 : "opacity-65 bg-[#FAF9F7]/50"
 }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-20 sm:w-24 aspect-[2/1] rounded-xl overflow-hidden bg-[#F1EFEA] shrink-0 border-[0.75px] border-[#E8E5DF]">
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
 banner.isActive ? "bg-[#1F8A68]" : "bg-[#AAA8A1]"
 }`}
                            />
                            <h4 className="text-xs sm:text-sm font-bold text-[#111110] truncate">
                              {banner.title}
                            </h4>
                          </div>
                          <p className="text-[11px] text-[#7D7C76] truncate">
                            {formatBannerActionSummary(banner.actionTab)} · Slot #{i + 1}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
                        <div className="flex items-center bg-[#F1EFEA] border-[0.75px] border-[#E8E5DF] rounded-xl overflow-hidden">
                          <button
                            type="button"
                            aria-label="Move banner up"
                            onClick={() => handleMoveOrder(banner, "up")}
                            disabled={i === 0 || isOperating}
                            className="p-2 text-[#7D7C76] hover:text-[#0E5A46] disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Move banner down"
                            onClick={() => handleMoveOrder(banner, "down")}
                            disabled={i === sortedBanners.length - 1 || isOperating}
                            className="p-2 border-l border-[#E8E5DF] text-[#7D7C76] hover:text-[#0E5A46] disabled:opacity-35 cursor-pointer"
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
 ? "bg-[#EAF2EF] text-[#0E5A46]"
 : "bg-[#F1EFEA] text-[#7D7C76]"
 }`}
                          >
                            {banner.isActive ? "Live" : "Paused"}
                          </button>
                          <button
                            type="button"
                            aria-label="Edit banner"
                            onClick={() => handleEdit(banner)}
                            className="h-8 w-8 rounded-xl bg-[#EAF2EF] text-[#0E5A46] hover:bg-[#111110] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete banner"
                            onClick={() => setDeletingBanner(banner)}
                            className="h-8 w-8 rounded-xl bg-[#FCEEEB] text-[#B8422B] hover:bg-[#B8422B] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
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
