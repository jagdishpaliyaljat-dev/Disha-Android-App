import React, { useState, useRef } from "react";
import { AppIcon } from "../ui/AppIcon";
import { Subject } from "../../types";
import {
  Camera,
  Upload,
  FileText,
  Image as ImageIcon,
  Trash2,
  RotateCw,
  Plus,
  AlertCircle,
  Layers,
  ClipboardPaste,
  ArrowUp,
  ArrowDown,
  BookOpen,
  Calendar,
  Clock,
  X,
  ShieldCheck,
  ChevronDown,
} from "lucide-react";

export interface UploadedFileItem {
  id: string;
  name: string;
  type: "image" | "pdf" | "json";
  base64Data: string;
  mimeType: string;
  pageNumber: number;
  previewUrl: string;
}

export interface ExamMetadata {
  examId: string;
  examName: string;
  paperYear: string;
  paperDate: string;
  paperName: string;
  shiftCode: string;
  selectedSubjectId?: string;
}

interface PaperUploadSectionProps {
  subjects: Subject[];
  onStartAnalysis: (
    files: UploadedFileItem[],
    rawText: string,
    metadata: ExamMetadata
  ) => void;
  isLoading: boolean;
  onOpenHistory: () => void;
}

const QUICK_EXAM_PRESETS = [
  "RAS Pre",
  "CET 12th",
  "CET Graduate",
  "Patwar",
  "Police SI",
  "REET L2",
];

export const PaperUploadSection: React.FC<PaperUploadSectionProps> = ({
  subjects,
  onStartAnalysis,
  isLoading,
  onOpenHistory,
}) => {
  void onOpenHistory;
  const [uploadMode, setUploadMode] = useState<"camera" | "images" | "pdf" | "paste" | "json">("camera");
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileItem[]>([]);
  const [pastedText, setPastedText] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  const [metadata, setMetadata] = useState<ExamMetadata>({
    examId: `exam-${Date.now()}`,
    examName: "New Exam Analysis",
    paperYear: new Date().getFullYear().toString(),
    paperDate: new Date().toISOString().split("T")[0],
    paperName: "General Paper",
    shiftCode: "Morning Shift",
    selectedSubjectId: "all",
  });

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const compressImageFile = (file: File, maxDim = 1600, quality = 0.85): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target?.result as string;
        if (!result || !file.type.startsWith("image/")) {
          resolve(result || "");
          return;
        }
        const img = new Image();
        img.onload = () => {
          let width = img.width;
          let height = img.height;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL("image/jpeg", quality));
          } else {
            resolve(result);
          }
        };
        img.onerror = () => resolve(result);
        img.src = result;
      };
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
  };

  const processFiles = async (
    files: FileList | File[],
    targetType: "image" | "pdf" | "json"
  ) => {
    setErrorMessage(null);
    if (!files || files.length === 0) return;

    try {
      const newItems: UploadedFileItem[] = [];
      const fileArray = Array.from(files);

      for (let i = 0; i < fileArray.length; i++) {
        const file = fileArray[i];

        let resolvedType = targetType;
        if (file.name.endsWith(".json") || file.type === "application/json") {
          resolvedType = "json";
        } else if (file.name.endsWith(".pdf") || file.type === "application/pdf") {
          resolvedType = "pdf";
        } else if (file.type.startsWith("image/")) {
          resolvedType = "image";
        }

        if (resolvedType === "pdf" && file.size > 4 * 1024 * 1024) {
          setErrorMessage(`PDF "${file.name}" 4MB se badi hai. Chhota PDF ya page photos upload karein.`);
          continue;
        }
        if (file.size > 20 * 1024 * 1024) {
          setErrorMessage(`"${file.name}" 20MB se badi hai.`);
          continue;
        }

        if (resolvedType === "json") {
          const text = await file.text();
          const item: UploadedFileItem = {
            id: `file-${Date.now()}-${i}`,
            name: file.name,
            type: "json",
            base64Data: "",
            mimeType: "application/json",
            pageNumber: uploadedFiles.length + i + 1,
            previewUrl: "",
          };
          setPastedText(text);
          setUploadedFiles([item]);
          setUploadMode("paste");
          return;
        }

        const dataUrl = await compressImageFile(file);
        const item: UploadedFileItem = {
          id: `file-${Date.now()}-${i}`,
          name: file.name,
          type: resolvedType as "image" | "pdf",
          base64Data: dataUrl,
          mimeType: file.type || (resolvedType === "pdf" ? "application/pdf" : "image/jpeg"),
          pageNumber: uploadedFiles.length + i + 1,
          previewUrl: dataUrl,
        };
        newItems.push(item);
      }

      setUploadedFiles((prev) => [...prev, ...newItems]);
    } catch {
      setErrorMessage("File read nahi ho payi. Dobara try karein.");
    }
  };

  const handleFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "image" | "pdf" | "json"
  ) => {
    if (e.target.files) {
      await processFiles(e.target.files, type);
    }
    e.target.value = "";
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const type = uploadMode === "pdf" ? "pdf" : uploadMode === "json" ? "json" : "image";
      await processFiles(e.dataTransfer.files, type);
    }
  };

  const handleRemoveFile = (id: string) => {
    setUploadedFiles((prev) =>
      prev
        .filter((f) => f.id !== id)
        .map((f, idx) => ({ ...f, pageNumber: idx + 1 }))
    );
  };

  const handleRotateFile = (id: string) => {
    setUploadedFiles((prev) =>
      prev.map((f) => {
        if (f.id !== id || f.type !== "image") return f;
        const img = new Image();
        img.src = f.previewUrl;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) return f;
        canvas.width = img.height || 600;
        canvas.height = img.width || 800;
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((90 * Math.PI) / 180);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        const rotatedUrl = canvas.toDataURL("image/jpeg", 0.9);
        return { ...f, previewUrl: rotatedUrl, base64Data: rotatedUrl };
      })
    );
  };

  const handleMoveFile = (index: number, direction: "up" | "down") => {
    setUploadedFiles((prev) => {
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy.map((item, idx) => ({ ...item, pageNumber: idx + 1 }));
    });
  };

  const handlePresetSelect = (preset: string) => {
    setMetadata((prev) => ({
      ...prev,
      examName: `${preset} ${prev.paperYear || new Date().getFullYear()}`,
    }));
  };

  const handleInsertSampleText = () => {
    setPastedText(
      `Q1. When was the Rajasthan Solar Energy Policy declared?\n(A) 2018 (B) 2019 (C) 2021 (D) 2022\n\nQ2. Who was the founder of the Chauhan dynasty of Sambhar?\n(A) Vasudeva (B) Ajayaraja (C) Vigraharaja (D) Prithviraj III\n\nQ3. Which river basin in Rajasthan has the highest water availability?\n(A) Chambal (B) Banas (C) Luni (D) Mahi`
    );
  };

  const handleSubmit = () => {
    setErrorMessage(null);

    if (uploadMode === "paste") {
      if (!pastedText.trim() || pastedText.trim().length < 20) {
        setErrorMessage("Kam se kam 20 characters ka question text paste karein.");
        return;
      }
      onStartAnalysis([], pastedText, metadata);
      return;
    }

    if (uploadedFiles.length === 0) {
      setErrorMessage("Kam se kam 1 exam page ya PDF upload karein.");
      return;
    }

    onStartAnalysis(uploadedFiles, "", metadata);
  };

  const sourceOptions = [
    { id: "camera", label: "Camera", icon: Camera },
    { id: "images", label: "Gallery", icon: ImageIcon },
    { id: "pdf", label: "PDF", icon: FileText },
    { id: "paste", label: "Paste", icon: ClipboardPaste },
    { id: "json", label: "JSON", icon: Layers },
  ] as const;

  const activeSource = sourceOptions.find((s) => s.id === uploadMode) ?? sourceOptions[0];

  return (
    <div className="space-y-4 pb-[calc(env(safe-area-inset-bottom)+5.5rem)] sm:pb-6">
      {/* Intro */}
      <div className="bg-[var(--disha-bg-surface)] rounded-3xl border border-[var(--disha-border-subtle)] p-4 sm:p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
            <AppIcon name="paper-scan" size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-[var(--disha-text-primary)] tracking-tight">
              Paper scan karo, match pao
            </h2>
            <p className="text-sm text-[var(--disha-text-secondary)] mt-1 leading-relaxed">
              Exam paper upload karo — Disha PYQ question bank se exact aur related questions ka match milega.
            </p>
            <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-500/8 px-2.5 py-1.5 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Paper aapke device par hi rehta hai</span>
            </div>
          </div>
        </div>
      </div>

      {/* Source picker */}
      <div className="bg-[var(--disha-bg-surface)] rounded-3xl border border-[var(--disha-border-subtle)] p-4 shadow-xs space-y-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--disha-text-muted)] mb-2">Paper source</p>
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {sourceOptions.map((opt) => {
              const Icon = opt.icon;
              const active = uploadMode === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setUploadMode(opt.id)}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl px-1 py-3 text-xs font-bold transition-ui border ${
                    active
                      ? "bg-disha-purple text-white border-disha-purple shadow-sm"
                      : "bg-[var(--disha-bg-subtle)] text-[var(--disha-text-secondary)] border-transparent hover:border-disha-purple/25 hover:text-disha-purple"
                  }`}
                >
                  <Icon className="w-4.5 h-4.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hidden inputs */}
        <input type="file" ref={cameraInputRef} accept="image/*" capture="environment" className="hidden" onChange={(e) => handleFileSelect(e, "image")} />
        <input type="file" ref={imageInputRef} accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => handleFileSelect(e, "image")} />
        <input type="file" ref={pdfInputRef} accept="application/pdf" className="hidden" onChange={(e) => handleFileSelect(e, "pdf")} />
        <input type="file" ref={jsonInputRef} accept="application/json" className="hidden" onChange={(e) => handleFileSelect(e, "json")} />

        {/* Action area */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed transition-ui ${
            isDragging
              ? "border-disha-purple bg-disha-purple/5"
              : "border-[var(--disha-border-subtle)] bg-[var(--disha-bg-subtle)]/40"
          }`}
        >
          {uploadMode === "camera" && (
            <div className="p-6 sm:p-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center mx-auto mb-3">
                <Camera className="w-7 h-7" />
              </div>
              <p className="text-sm font-bold text-[var(--disha-text-primary)]">Camera se page scan karein</p>
              <p className="text-xs text-[var(--disha-text-muted)] mt-1 max-w-xs mx-auto">Seedha rakhein, achhi light ho. Ek-ek page scan kar sakte hain.</p>
              <button onClick={() => cameraInputRef.current?.click()} className="mt-4 inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-disha-purple text-white font-bold text-sm shadow-sm active:scale-[0.98] transition-ui">
                <Camera className="w-4 h-4" />
                <span>Page {uploadedFiles.length + 1} scan karein</span>
              </button>
            </div>
          )}

          {uploadMode === "images" && (
            <div className="p-6 sm:p-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center mx-auto mb-3">
                <ImageIcon className="w-7 h-7" />
              </div>
              <p className="text-sm font-bold text-[var(--disha-text-primary)]">Gallery se photos chunein</p>
              <p className="text-xs text-[var(--disha-text-muted)] mt-1 max-w-xs mx-auto">JPG, PNG, WEBP. Multiple pages ek saath select kar sakte hain.</p>
              <button onClick={() => imageInputRef.current?.click()} className="mt-4 inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-disha-purple text-white font-bold text-sm shadow-sm active:scale-[0.98] transition-ui">
                <Upload className="w-4 h-4" />
                <span>Photos select karein</span>
              </button>
            </div>
          )}

          {uploadMode === "pdf" && (
            <div className="p-6 sm:p-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center mx-auto mb-3">
                <FileText className="w-7 h-7" />
              </div>
              <p className="text-sm font-bold text-[var(--disha-text-primary)]">Exam PDF upload karein</p>
              <p className="text-xs text-[var(--disha-text-muted)] mt-1 max-w-xs mx-auto">Official exam PDF (max 4MB). Multi-page PDF supported.</p>
              <button onClick={() => pdfInputRef.current?.click()} className="mt-4 inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-disha-purple text-white font-bold text-sm shadow-sm active:scale-[0.98] transition-ui">
                <FileText className="w-4 h-4" />
                <span>PDF chunein</span>
              </button>
            </div>
          )}

          {uploadMode === "json" && (
            <div className="p-6 sm:p-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center mx-auto mb-3">
                <Layers className="w-7 h-7" />
              </div>
              <p className="text-sm font-bold text-[var(--disha-text-primary)]">MCQ JSON import karein</p>
              <p className="text-xs text-[var(--disha-text-muted)] mt-1 max-w-xs mx-auto">Pehle se formatted question JSON file.</p>
              <button onClick={() => jsonInputRef.current?.click()} className="mt-4 inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-disha-purple text-white font-bold text-sm shadow-sm active:scale-[0.98] transition-ui">
                <Upload className="w-4 h-4" />
                <span>JSON file chunein</span>
              </button>
            </div>
          )}

          {uploadMode === "paste" && (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm font-bold text-[var(--disha-text-primary)] flex items-center gap-2">
                  <ClipboardPaste className="w-4 h-4 text-disha-purple" />
                  <span>Questions paste karein</span>
                </label>
                <div className="flex items-center gap-3">
                  <button type="button" onClick={handleInsertSampleText} className="text-xs font-semibold text-disha-purple hover:underline">Sample</button>
                  {pastedText && (
                    <button type="button" onClick={() => setPastedText("")} className="text-xs font-semibold text-rose-500 hover:underline">Clear</button>
                  )}
                </div>
              </div>
              <textarea
                rows={8}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={"Yahan exam questions paste karein...\n\nQ1. Rajasthan Solar Energy Policy kab ghoshit hui?\n(A) 2018 (B) 2019 (C) 2021 (D) 2022"}
                className="w-full p-3.5 rounded-2xl bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] text-sm text-[var(--disha-text-primary)] focus:outline-hidden focus:ring-2 focus:ring-disha-purple/30 focus:border-disha-purple leading-relaxed placeholder:text-[var(--disha-text-muted)]"
              />
              <p className="text-xs text-[var(--disha-text-muted)] flex justify-between">
                <span>Hindi / English dono supported</span>
                <span className="tabular-nums">{pastedText.length} chars</span>
              </p>
            </div>
          )}
        </div>

        {/* Uploaded files */}
        {uploadedFiles.length > 0 && uploadMode !== "paste" && (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[var(--disha-text-primary)]">
                Pages <span className="text-[var(--disha-text-muted)] font-semibold">({uploadedFiles.length})</span>
              </p>
              <button
                onClick={() => {
                  if (uploadMode === "camera") cameraInputRef.current?.click();
                  else if (uploadMode === "images") imageInputRef.current?.click();
                  else if (uploadMode === "json") jsonInputRef.current?.click();
                  else pdfInputRef.current?.click();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-disha-purple hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Page add karein</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {uploadedFiles.map((file, idx) => (
                <div key={file.id} className="rounded-2xl border border-[var(--disha-border-subtle)] bg-[var(--disha-bg-subtle)]/40 overflow-hidden">
                  {file.type === "image" ? (
                    <div className="relative aspect-[4/3] bg-[var(--disha-bg-subtle)]">
                      <img src={file.previewUrl} alt={`Page ${file.pageNumber}`} className="w-full h-full object-cover" loading="lazy" decoding="async" />
                      <span className="absolute top-2 left-2 bg-[var(--disha-bg-surface)]/95 text-[var(--disha-text-primary)] text-xs font-semibold px-2 py-1 rounded-lg border border-[var(--disha-border-subtle)] tabular-nums">
                        {file.pageNumber}
                      </span>
                    </div>
                  ) : (
                    <div className="aspect-[4/3] flex flex-col items-center justify-center gap-2 p-3 text-center">
                      {file.type === "json" ? <Layers className="w-7 h-7 text-disha-purple" /> : <FileText className="w-7 h-7 text-rose-500" />}
                      <span className="text-xs font-semibold text-[var(--disha-text-primary)] line-clamp-2 break-all">{file.name}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-1 px-2 py-2 border-t border-[var(--disha-border-subtle)] bg-[var(--disha-bg-surface)]">
                    <span className="text-xs font-medium text-[var(--disha-text-muted)] truncate">{file.name}</span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {idx > 0 && (
                        <button onClick={() => handleMoveFile(idx, "up")} className="p-1.5 rounded-lg text-[var(--disha-text-muted)] hover:text-disha-purple hover:bg-disha-purple/8" title="Move up"><ArrowUp className="w-3.5 h-3.5" /></button>
                      )}
                      {idx < uploadedFiles.length - 1 && (
                        <button onClick={() => handleMoveFile(idx, "down")} className="p-1.5 rounded-lg text-[var(--disha-text-muted)] hover:text-disha-purple hover:bg-disha-purple/8" title="Move down"><ArrowDown className="w-3.5 h-3.5" /></button>
                      )}
                      {file.type === "image" && (
                        <button onClick={() => handleRotateFile(file.id)} className="p-1.5 rounded-lg text-[var(--disha-text-muted)] hover:text-disha-purple hover:bg-disha-purple/8" title="Rotate"><RotateCw className="w-3.5 h-3.5" /></button>
                      )}
                      <button onClick={() => handleRemoveFile(file.id)} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40" title="Remove"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Exam details */}
      <div className="bg-[var(--disha-bg-surface)] rounded-3xl border border-[var(--disha-border-subtle)] p-4 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-disha-purple" />
          <h3 className="text-sm font-semibold text-[var(--disha-text-primary)]">Exam details</h3>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--disha-text-muted)]">Quick select</p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_EXAM_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handlePresetSelect(preset)}
                className="min-h-[44px] px-3.5 py-2 rounded-full bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-xs font-semibold text-[var(--disha-text-secondary)] hover:border-disha-purple/40 hover:text-disha-purple active:scale-[0.98] transition-ui"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-semibold text-[var(--disha-text-secondary)] block mb-1.5">Exam name</span>
            <input
              type="text"
              value={metadata.examName}
              onChange={(e) => setMetadata({ ...metadata, examName: e.target.value })}
              placeholder="e.g. RAS Pre 2024"
              className="w-full px-3.5 py-3 rounded-2xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-sm text-[var(--disha-text-primary)] focus:outline-hidden focus:ring-2 focus:ring-disha-purple/25 focus:border-disha-purple"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-[var(--disha-text-secondary)] block mb-1.5">Year</span>
            <input
              type="text"
              value={metadata.paperYear}
              onChange={(e) => setMetadata({ ...metadata, paperYear: e.target.value })}
              placeholder="2025"
              className="w-full px-3.5 py-3 rounded-2xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-sm text-[var(--disha-text-primary)] focus:outline-hidden focus:ring-2 focus:ring-disha-purple/25 focus:border-disha-purple tabular-nums"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-semibold text-[var(--disha-text-secondary)] block mb-1.5">Match subject</span>
          <select
            value={metadata.selectedSubjectId || "all"}
            onChange={(e) => setMetadata({ ...metadata, selectedSubjectId: e.target.value })}
            className="w-full px-3.5 py-3 rounded-2xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-sm text-[var(--disha-text-primary)] focus:outline-hidden focus:ring-2 focus:ring-disha-purple/25 focus:border-disha-purple"
          >
            <option value="all">All subjects (recommended)</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.hindiName || s.name}</option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => setShowMoreDetails((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--disha-text-muted)] hover:text-disha-purple"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${showMoreDetails ? "rotate-180" : ""}`} />
          <span>{showMoreDetails ? "Kam details" : "More details (shift/date)"}</span>
        </button>

        {showMoreDetails && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="block">
              <span className="text-xs font-semibold text-[var(--disha-text-secondary)] block mb-1.5 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />Shift / Series</span>
              <input
                type="text"
                value={metadata.shiftCode}
                onChange={(e) => setMetadata({ ...metadata, shiftCode: e.target.value })}
                placeholder="Shift 1 / Series A"
                className="w-full px-3.5 py-3 rounded-2xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-sm text-[var(--disha-text-primary)] focus:outline-hidden focus:ring-2 focus:ring-disha-purple/25 focus:border-disha-purple"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[var(--disha-text-secondary)] block mb-1.5 flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" />Exam date</span>
              <input
                type="date"
                value={metadata.paperDate}
                onChange={(e) => setMetadata({ ...metadata, paperDate: e.target.value })}
                className="w-full px-3.5 py-3 rounded-2xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-sm text-[var(--disha-text-primary)] focus:outline-hidden focus:ring-2 focus:ring-disha-purple/25 focus:border-disha-purple"
              />
            </label>
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-center gap-2.5 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{errorMessage}</span>
          <button onClick={() => setErrorMessage(null)} className="p-1 rounded-md hover:bg-rose-100 dark:hover:bg-rose-900/40" aria-label="Dismiss"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* CTA */}
      <button
        onClick={handleSubmit}
        disabled={isLoading}
        className="w-full py-4 px-5 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.99] text-white font-semibold text-base flex items-center justify-center gap-2.5 shadow-sm transition-ui disabled:opacity-60 disabled:pointer-events-none"
      >
        {isLoading ? (
          <>
            <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            <span>Scan ho raha hai...</span>
          </>
        ) : (
          <>
            <AppIcon name="paper-scan" size={20} />
            <span>Scan & Match karein</span>
          </>
        )}
      </button>

      <p className="text-center text-xs text-[var(--disha-text-muted)]">
        Tip: Clear photo + seedha page = behtar result.
      </p>
    </div>
  );
};
