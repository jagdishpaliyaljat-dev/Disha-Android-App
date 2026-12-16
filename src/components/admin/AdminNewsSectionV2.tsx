import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import { CardGridSkeleton } from "./AdminSkeletonLoaders";
import {
  Newspaper,
  Plus,
  Edit2,
  Trash2,
  Eye,
  CheckCircle2,
  AlertCircle,
  Clock,
  Upload,
  ArrowLeft,
  Pin,
  Star,
  X,
  Tag,
  FolderPlus,
  Check,
} from "lucide-react";
import { NewsArticle } from "../../types";
import { ArticleBlockEditorModal } from "./ArticleBlockEditorModal";
import { SmartArticleImportModal } from "./SmartArticleImportModal";
import { ConfirmDialog } from "./ConfirmDialog";
import {
  fetchAllArticlesAdmin,
  fetchArticleByIdAdmin,
  saveArticleAdmin,
  deleteArticleAdmin,
  bulkSaveArticlesAdmin,
  bulkDeleteArticlesAdmin,
  bulkRefreshArticlesPublishDate,
  refreshSingleArticleDate,
  fetchArticleCategories,
  saveArticleCategory,
  deleteArticleCategory,
  DEFAULT_ARTICLE_CATEGORIES,
  SaveProgress,
} from "../../utils/articleStorage";

interface AdminNewsSectionProps {
  onBackToAdmin?: () => void;
  onPreviewArticle?: (slug: string) => void;
}

export function AdminNewsSection({
  onBackToAdmin,
  onPreviewArticle,
}: AdminNewsSectionProps) {
  const [articles, setArticles] = React.useState<NewsArticle[]>([]);
  const [categories, setCategories] = React.useState<string[]>(DEFAULT_ARTICLE_CATEGORIES);
  const [loading, setLoading] = React.useState(true);
  const [actionLoading, setActionLoading] = React.useState<string | null>(null);
  const [notification, setNotification] = React.useState<{ type: "success" | "error"; message: string } | null>(null);

  // Category Management State
  const [isManageCategoriesOpen, setIsManageCategoriesOpen] = React.useState(false);
  const [newCategoryInput, setNewCategoryInput] = React.useState("");
  const [categoryDeleteTarget, setCategoryDeleteTarget] = React.useState<string | null>(null);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = React.useState(false);

  // Editor & Import Modals
  const [isEditorOpen, setIsEditorOpen] = React.useState(false);
  const [editingArticle, setEditingArticle] = React.useState<Partial<NewsArticle> | null>(null);
  const [isSmartImportOpen, setIsSmartImportOpen] = React.useState(false);
  const [saveProgress, setSaveProgress] = React.useState<SaveProgress | null>(null);

  // Confirm Dialogs
  const [isConfirmRefreshAllOpen, setIsConfirmRefreshAllOpen] = React.useState(false);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = React.useState<{ id: string; title: string } | null>(null);

  const showNotice = React.useCallback((type: "success" | "error", message: string, durationMs = 3000) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), durationMs);
  }, []);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [artList, catList] = await Promise.all([
        fetchAllArticlesAdmin(),
        fetchArticleCategories(),
      ]);
      setArticles(artList);
      setCategories(catList);
    } catch (err: any) {
      showNotice("error", err?.message || "Failed to load articles.");
    } finally {
      setLoading(false);
    }
  }, [showNotice]);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateCategory = async (catName: string) => {
    const name = catName.trim();
    if (!name) return;
    try {
      const updatedCats = await saveArticleCategory(name);
      setCategories(updatedCats);
      setNewCategoryInput("");
      if (editingArticle) {
        setEditingArticle((prev) => ({ ...prev, category: name }));
      }
      showNotice("success", `Category "${name}" created.`);
    } catch (err: any) {
      showNotice("error", err?.message || "Failed to create category.");
    }
  };

  const executeDeleteCategory = async () => {
    if (!categoryDeleteTarget) return;
    const catName = categoryDeleteTarget;
    try {
      const updatedCats = await deleteArticleCategory(catName);
      setCategories(updatedCats);
      showNotice("success", `Category "${catName}" removed.`);
    } catch (err: any) {
      showNotice("error", err?.message || "Failed to delete category.");
    } finally {
      setCategoryDeleteTarget(null);
    }
  };

  const handleOpenCreate = () => {
    setEditingArticle({
      title: "",
      slug: "",
      category: categories[0] || "General",
      excerpt: "",
      content: "",
      blocks: [],
      status: "published",
      coverImageUrl: "",
      authorName: "Disha PYQ Editorial",
      tags: [],
      faqs: [],
    });
    setIsEditorOpen(true);
  };

  const handleOpenEdit = async (article: NewsArticle) => {
    setActionLoading(`load-${article.id}`);
    try {
      const fullArt = await fetchArticleByIdAdmin(article.id);
      if (!fullArt) throw new Error("Article not found in cloud.");
      setEditingArticle({
        ...fullArt,
        content: fullArt.content || "",
        blocks: Array.isArray(fullArt.blocks) ? fullArt.blocks : [],
      });
      setIsEditorOpen(true);
    } catch (err: any) {
      showNotice("error", "Failed to load article: " + (err?.message || "Unknown error"));
    } finally {
      setActionLoading(null);
    }
  };

  const handleSave = async (articleToSave?: Partial<NewsArticle>) => {
    const target = articleToSave || editingArticle;
    if (!target?.title?.trim()) {
      showNotice("error", "Title is required.");
      return;
    }

    setActionLoading("save");
    setSaveProgress({ percent: 0, stage: "metadata", currentBatch: 0, totalBatches: 1 });
    try {
      const saved = await saveArticleAdmin(target, (p) => setSaveProgress(p));
      setArticles((prev) => [saved, ...prev.filter((a) => a.id !== saved.id)]);
      setIsEditorOpen(false);
      setEditingArticle(null);
      showNotice("success", `Article "${saved.title}" saved.`);
    } catch (err: any) {
      showNotice("error", err?.message || "Failed to save article.");
    } finally {
      setActionLoading(null);
      setSaveProgress(null);
    }
  };

  const handleSaveImportedArticle = async (
    articleToSave: Partial<NewsArticle>,
    onProgress?: (progress: any) => void
  ) => {
    setActionLoading("import-save");
    setSaveProgress({ percent: 0, stage: "metadata", currentBatch: 0, totalBatches: 1 });
    try {
      const saved = await saveArticleAdmin(articleToSave, (p) => {
        setSaveProgress(p);
        onProgress?.(p);
      });
      setArticles((prev) => [saved, ...prev.filter((a) => a.id !== saved.id)]);
      showNotice("success", `Article "${saved.title}" imported.`);
    } catch (err: any) {
      showNotice("error", err?.message || "Failed to save imported article.");
      throw err;
    } finally {
      setActionLoading(null);
      setSaveProgress(null);
    }
  };

  const executeDeleteArticle = async () => {
    if (!deleteConfirmTarget) return;
    const { id, title } = deleteConfirmTarget;
    setActionLoading(`delete-${id}`);
    try {
      await deleteArticleAdmin(id);
      setArticles((prev) => prev.filter((a) => a.id !== id));
      setSelectedIds((prev) => prev.filter((item) => item !== id));
      showNotice("success", `Deleted "${title}".`);
    } catch (err: any) {
      showNotice("error", err?.message || "Failed to delete article.");
    } finally {
      setActionLoading(null);
      setDeleteConfirmTarget(null);
    }
  };

  const handleTogglePin = async (article: NewsArticle) => {
    const updated: NewsArticle = {
      ...article,
      isPinned: !article.isPinned,
      pinnedAt: !article.isPinned ? new Date().toISOString() : undefined,
    };
    try {
      await saveArticleAdmin(updated);
      setArticles((prev) => prev.map((a) => (a.id === article.id ? updated : a)));
      showNotice("success", updated.isPinned ? "Pinned to top." : "Unpinned.", 2500);
    } catch (err: any) {
      showNotice("error", "Failed to update pin: " + (err?.message || "Error"));
    }
  };

  const handleToggleFeature = async (article: NewsArticle) => {
    const updated: NewsArticle = { ...article, isFeatured: !article.isFeatured };
    try {
      await saveArticleAdmin(updated);
      setArticles((prev) => prev.map((a) => (a.id === article.id ? updated : a)));
      showNotice("success", updated.isFeatured ? "Marked as featured." : "Removed from featured.", 2500);
    } catch (err: any) {
      showNotice("error", "Failed to update featured status: " + (err?.message || "Error"));
    }
  };

  const handleRefreshSingleArticleDate = async (articleId: string) => {
    setActionLoading(`refresh-date-${articleId}`);
    try {
      const updated = await refreshSingleArticleDate(articleId);
      setArticles((prev) => prev.map((a) => (a.id === articleId ? updated : a)));
      showNotice("success", `Date synced for "${updated.title}".`);
    } catch (err: any) {
      showNotice("error", err?.message || "Failed to sync date.");
    } finally {
      setActionLoading(null);
    }
  };

  const executeRefreshAllDates = async () => {
    setIsConfirmRefreshAllOpen(false);
    setActionLoading("refresh-all-dates");
    try {
      const result = await bulkRefreshArticlesPublishDate();
      await loadData();
      showNotice("success", result.message || "All article dates updated to today!", 4000);
    } catch (err: any) {
      showNotice("error", err?.message || "Failed to refresh dates.", 4000);
    } finally {
      setActionLoading(null);
    }
  };

  // Selection & Bulk Actions
  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allSelected = articles.length > 0 && selectedIds.length === articles.length;

  const handleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(articles.map((a) => a.id));
    }
  };

  const handleBulkStatus = async (status: "published" | "draft") => {
    if (selectedIds.length === 0) return;
    setActionLoading(`bulk-${status}`);
    try {
      await bulkSaveArticlesAdmin(selectedIds, { status });
      const count = selectedIds.length;
      setArticles((prev) => prev.map((a) => (selectedIds.includes(a.id) ? { ...a, status } : a)));
      setSelectedIds([]);
      showNotice("success", `Updated ${count} article(s) to ${status}.`);
    } catch (err: any) {
      showNotice("error", "Bulk update failed: " + (err?.message || "Error"));
    } finally {
      setActionLoading(null);
    }
  };

  const executeBulkDeleteArticles = async () => {
    if (selectedIds.length === 0) {
      setIsBulkDeleteConfirmOpen(false);
      return;
    }
    setActionLoading("bulk-delete");
    try {
      await bulkDeleteArticlesAdmin(selectedIds);
      const count = selectedIds.length;
      setArticles((prev) => prev.filter((a) => !selectedIds.includes(a.id)));
      setSelectedIds([]);
      showNotice("success", `Deleted ${count} article(s).`);
    } catch (err: any) {
      showNotice("error", err?.message || "Bulk delete failed.");
    } finally {
      setActionLoading(null);
      setIsBulkDeleteConfirmOpen(false);
    }
  };

  return (
    <div className="min-h-full pb-24 space-y-4 overflow-x-hidden">
      {/* 1. Sticky Mobile-First Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-ink-900/95 backdrop-blur-md border-b border-slate-200 dark:border-ink-700 -mx-3 px-3 sm:mx-0 sm:px-4 py-3 rounded-b-2xl sm:rounded-2xl sm:border">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBackToAdmin && (
              <button
                type="button"
                onClick={onBackToAdmin}
                aria-label="Back to Admin"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 dark:bg-ink-800 hover:bg-slate-200/70 dark:hover:bg-ink-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 transition-ui cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
                  Articles
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[11px] font-bold tabular-nums shrink-0">
                  {articles.length}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Separate CMS for Exam News &amp; Guides
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="min-h-[44px] px-4 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold transition-ui flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>New Article</span>
          </button>
        </div>

        {/* Secondary Actions Row (wraps cleanly on mobile) */}
        <div className="flex flex-wrap items-center gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-ink-800">
          <button
            type="button"
            onClick={() => setIsSmartImportOpen(true)}
            className="min-h-[44px] px-3 bg-slate-100 dark:bg-ink-800 border border-slate-200 dark:border-ink-700 text-slate-700 dark:text-slate-200 hover:border-disha-purple rounded-xl text-xs font-bold transition-ui flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Smart Import</span>
          </button>

          <button
            type="button"
            onClick={() => setIsManageCategoriesOpen(true)}
            className="min-h-[44px] px-3 bg-slate-100 dark:bg-ink-800 border border-slate-200 dark:border-ink-700 text-slate-700 dark:text-slate-200 hover:border-disha-purple rounded-xl text-xs font-bold transition-ui flex items-center gap-1.5 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Categories</span>
          </button>

          <button
            type="button"
            onClick={() => setIsConfirmRefreshAllOpen(true)}
            disabled={actionLoading === "refresh-all-dates" || articles.length === 0}
            className="min-h-[44px] px-3 bg-slate-100 dark:bg-ink-800 border border-slate-200 dark:border-ink-700 text-slate-700 dark:text-slate-200 hover:border-disha-purple rounded-xl text-xs font-bold transition-ui flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Clock className={`w-3.5 h-3.5 ${actionLoading === "refresh-all-dates" ? "animate-spin" : ""}`} />
            <span>{actionLoading === "refresh-all-dates" ? "Syncing..." : "Refresh Dates"}</span>
          </button>

          {articles.length > 0 && (
            <button
              type="button"
              onClick={handleSelectAll}
              className="min-h-[44px] px-3 ml-auto bg-slate-100 dark:bg-ink-800 border border-slate-200 dark:border-ink-700 text-slate-700 dark:text-slate-200 hover:border-disha-purple rounded-xl text-xs font-bold transition-ui flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{allSelected ? "Unselect All" : "Select All"}</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Articles List (Mobile-First Cards) */}
      {loading ? (
        <CardGridSkeleton count={4} />
      ) : articles.length === 0 ? (
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-700 rounded-2xl p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center">
            <Newspaper className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">No Articles Yet</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Create your first article or import one using Smart Import.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="min-h-[44px] px-5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold transition-ui inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Article</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {articles.map((article) => {
            const isSelected = selectedIds.includes(article.id);
            const isPublished = article.status === "published";
            const isLoadingThis = actionLoading === `load-${article.id}`;
            const isSyncingDate = actionLoading === `refresh-date-${article.id}`;
            const dateLabel = new Date(article.publishedAt || article.createdAt).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            });

            return (
              <div
                key={article.id}
                className={`bg-white dark:bg-ink-800 border rounded-2xl p-3.5 space-y-3 transition-colors ${
                  isSelected
                    ? "border-disha-purple ring-1 ring-disha-purple/30"
                    : "border-slate-200 dark:border-ink-700"
                }`}
              >
                {/* Card Top: Checkbox + Cover + Title + Meta */}
                <div className="flex items-start gap-3">
                  <label className="min-w-[44px] min-h-[44px] -ml-2 -mt-1 flex items-center justify-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleSelect(article.id)}
                      aria-label={`Select ${article.title}`}
                      className="w-4 h-4 rounded border-slate-300 dark:border-ink-600 text-disha-purple focus:ring-disha-purple cursor-pointer"
                    />
                  </label>

                  <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-700 overflow-hidden shrink-0">
                    {article.coverImageUrl ? (
                      <img
                        src={article.coverImageUrl}
                        alt={article.title || "Article cover"}
                        width={48}
                        height={48}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <Newspaper className="w-5 h-5" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(article)}
                      className="text-left w-full text-sm font-bold text-slate-900 dark:text-white leading-snug line-clamp-2 hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors cursor-pointer"
                    >
                      {article.title || "Untitled Article"}
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                          isPublished
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isPublished ? "bg-emerald-500" : "bg-amber-500"
                          }`}
                        />
                        {article.status}
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                        {article.category}
                      </span>
                      <span>•</span>
                      <span className="tabular-nums">{article.views || 0} views</span>
                      <span>•</span>
                      <span className="tabular-nums">{dateLabel}</span>
                    </div>

                    {article.slug && (
                      <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate">
                        /{article.slug}
                      </p>
                    )}
                  </div>
                </div>

                {/* Card Bottom: 44px Mobile-Friendly Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-ink-700/70">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(article)}
                    disabled={isLoadingThis}
                    className="min-h-[44px] px-3 rounded-xl bg-disha-purple/10 hover:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light text-xs font-bold flex items-center gap-1.5 transition-ui cursor-pointer disabled:opacity-50"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>{isLoadingThis ? "Loading..." : "Edit"}</span>
                  </button>

                  {onPreviewArticle && article.slug && (
                    <button
                      type="button"
                      onClick={() => onPreviewArticle(article.slug)}
                      className="min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-ink-900 hover:bg-slate-200/70 dark:hover:bg-ink-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-ui cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleTogglePin(article)}
                    aria-label={article.isPinned ? "Unpin article" : "Pin article"}
                    title={article.isPinned ? "Unpin" : "Pin"}
                    className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-ui cursor-pointer ${
                      article.isPinned
                        ? "bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light"
                        : "bg-slate-100 dark:bg-ink-900 text-slate-500 dark:text-slate-400 hover:text-disha-purple"
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleFeature(article)}
                    aria-label={article.isFeatured ? "Unfeature article" : "Feature article"}
                    title={article.isFeatured ? "Featured" : "Mark Featured"}
                    className={`min-h-[44px] min-w-[44px] px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-ui cursor-pointer ${
                      article.isFeatured
                        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        : "bg-slate-100 dark:bg-ink-900 text-slate-500 dark:text-slate-400 hover:text-amber-600"
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRefreshSingleArticleDate(article.id)}
                    disabled={isSyncingDate}
                    aria-label="Sync article date"
                    title="Sync Date"
                    className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-500 dark:text-slate-400 hover:text-disha-purple flex items-center justify-center transition-ui cursor-pointer disabled:opacity-50"
                  >
                    <Clock className={`w-3.5 h-3.5 ${isSyncingDate ? "animate-spin" : ""}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteConfirmTarget({ id: article.id, title: article.title })}
                    aria-label={`Delete ${article.title}`}
                    title="Delete"
                    className="min-h-[44px] min-w-[44px] ml-auto px-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/50 flex items-center justify-center transition-ui cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Sticky Bottom Bulk Action Bar (appears when 1+ articles selected) */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-24px)] max-w-xl bg-slate-900 dark:bg-ink-800 text-white border border-slate-700 dark:border-ink-600 rounded-2xl p-2.5 shadow-2xl flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 pl-1.5">
              <span className="text-xs font-bold tabular-nums">
                {selectedIds.length} selected
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="min-h-[36px] px-2 rounded-lg text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleBulkStatus("published")}
                disabled={Boolean(actionLoading)}
                className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Publish
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus("draft")}
                disabled={Boolean(actionLoading)}
                className="min-h-[40px] px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Draft
              </button>
              <button
                type="button"
                onClick={() => setIsBulkDeleteConfirmOpen(true)}
                disabled={Boolean(actionLoading)}
                className="min-h-[40px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4. Manage Categories Modal */}
      {isManageCategoriesOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-ink-800 w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-ink-600 p-5 sm:p-6 space-y-5 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-ink-700">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
                  <FolderPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Article Categories
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Create or remove categories
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsManageCategoriesOpen(false)}
                aria-label="Close categories modal"
                className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreateCategory(newCategoryInput);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={newCategoryInput}
                onChange={(e) => setNewCategoryInput(e.target.value)}
                placeholder="e.g. Result & Answer Key"
                className="flex-1 min-h-[44px] px-3.5 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-base sm:text-sm font-medium text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={!newCategoryInput.trim()}
                className="min-h-[44px] px-4 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
              >
                Create
              </button>
            </form>

            <div className="overflow-y-auto space-y-1.5 pr-1 flex-1">
              {categories.map((cat) => {
                const isDefault = DEFAULT_ARTICLE_CATEGORIES.includes(cat);
                return (
                  <div
                    key={cat}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200/70 dark:border-ink-700 text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Tag className="w-3.5 h-3.5 text-disha-purple shrink-0" />
                      <span className="truncate">{cat}</span>
                      {isDefault && (
                        <span className="text-[10px] px-2 py-0.5 bg-slate-200 dark:bg-ink-700 text-slate-600 dark:text-slate-300 rounded-full font-medium shrink-0">
                          Default
                        </span>
                      )}
                    </div>
                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() => setCategoryDeleteTarget(cat)}
                        aria-label={`Delete category ${cat}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 5. Article Editor Modal (Blocks / SEO / Preview) */}
      {isEditorOpen && editingArticle && (
        <ArticleBlockEditorModal
          isOpen={isEditorOpen}
          editingArticle={editingArticle}
          categories={categories}
          onSave={handleSave}
          onClose={() => {
            setIsEditorOpen(false);
            setEditingArticle(null);
          }}
          actionLoading={actionLoading}
          saveProgress={saveProgress}
          handleCreateCategory={handleCreateCategory}
        />
      )}

      {/* 6. Smart Import Modal */}
      {isSmartImportOpen && (
        <SmartArticleImportModal
          isOpen={isSmartImportOpen}
          onClose={() => setIsSmartImportOpen(false)}
          existingArticles={articles}
          categories={categories}
          onSaveArticle={handleSaveImportedArticle}
        />
      )}

      {/* 7. Toast Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[100] w-[calc(100vw-32px)] max-w-md"
          >
            <div
              className={`p-3.5 rounded-2xl shadow-2xl border flex items-start gap-3 ${
                notification.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/90 dark:border-emerald-800 dark:text-emerald-200"
                  : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/90 dark:border-rose-800 dark:text-rose-200"
              }`}
            >
              {notification.type === "success" ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-500 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 text-rose-500 mt-0.5" />
              )}
              <p className="flex-1 text-xs sm:text-sm font-bold leading-snug">{notification.message}</p>
              <button
                type="button"
                onClick={() => setNotification(null)}
                aria-label="Dismiss notification"
                className="p-1 hover:bg-black/5 dark:hover:bg-white/5 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4 opacity-60" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 8. Confirm Dialogs */}
      <ConfirmDialog
        isOpen={isConfirmRefreshAllOpen}
        title="Refresh All Article Dates"
        message="Update publication dates for all published articles to today?"
        confirmText="Refresh All Dates"
        cancelText="Cancel"
        isDeleting={false}
        onConfirm={executeRefreshAllDates}
        onClose={() => setIsConfirmRefreshAllOpen(false)}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteConfirmTarget)}
        title="Delete Article"
        message={`Permanently delete "${deleteConfirmTarget?.title || "this article"}"? This action cannot be undone.`}
        confirmText="Delete Article"
        cancelText="Cancel"
        isDeleting={Boolean(actionLoading && deleteConfirmTarget && actionLoading === `delete-${deleteConfirmTarget.id}`)}
        onConfirm={executeDeleteArticle}
        onClose={() => setDeleteConfirmTarget(null)}
      />

      <ConfirmDialog
        isOpen={isBulkDeleteConfirmOpen}
        title="Bulk Delete Articles"
        message={`Permanently delete ${selectedIds.length} selected article(s)?`}
        confirmText={`Delete ${selectedIds.length} Articles`}
        cancelText="Cancel"
        isDeleting={actionLoading === "bulk-delete"}
        onConfirm={executeBulkDeleteArticles}
        onClose={() => setIsBulkDeleteConfirmOpen(false)}
      />

      <ConfirmDialog
        isOpen={Boolean(categoryDeleteTarget)}
        title="Delete Category"
        message={`Delete category "${categoryDeleteTarget}"?`}
        confirmText="Delete Category"
        cancelText="Cancel"
        isDeleting={false}
        onConfirm={executeDeleteCategory}
        onClose={() => setCategoryDeleteTarget(null)}
      />
    </div>
  );
}
