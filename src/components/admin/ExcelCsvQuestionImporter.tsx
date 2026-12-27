import * as React from "react";
import { triggerAdminToast } from "../../utils/adminToast";
import {
  FileSpreadsheet,
  Upload,
  Download,
  AlertCircle,
  CheckCircle2,
  Trash2,
  HelpCircle,
  X,
  FileText,
  Sparkles,
  ChevronDown,
  Layers,
  Plus
} from "lucide-react";
import { Subject, Chapter, Topic, SubTopic, Question, ExamHistoryEntry, QuestionClassification } from "../../types";
import { detectQuestionExams } from "../../lib/mcqImport/examDetector";
import { getSubTopicDisplayName } from "../../utils/curriculumUtils";
import { addSubTopic, loadUserQuestionsStore, saveUserQuestionsStore } from "../../utils/questionsStorage";
import { saveSubTopicToSupabase } from "../../utils/supabaseSyncService";
import { getLatestTopicForChapter, getLatestSubTopicForTopic } from "../../utils/curriculumLatestHelper";

export function resolveSubTopicFromRow(
  topic: Topic | undefined | null,
  rawCell?: string | null
): SubTopic | null {
  const normalized = String(rawCell ?? "").trim().toLowerCase();
  if (!normalized || !topic || !Array.isArray(topic.subTopics) || topic.subTopics.length === 0) {
    return null;
  }
  return (
    topic.subTopics.find((st) => {
      if (!st) return false;
      const candidates = [
        st.title,
        st.hindiTitle,
        (st as any).name,
        (st as any).hindi_name,
        st.id,
      ];
      return candidates.some((c) => typeof c === "string" && c.trim().toLowerCase() === normalized);
    }) || null
  );
}

interface ExcelCsvQuestionImporterProps {
  subjects: Subject[];
  chapters: Chapter[];
  initialSubjectId?: string;
  initialChapterId?: string;
  initialTopicId?: string;
  initialSubTopicId?: string;
  onClose: () => void;
  onImportQuestions: (questions: Question[], newTopic?: Topic) => void;
  fullScreen?: boolean;
}

interface ParsedRow {
  id: string;
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty?: "easy" | "medium" | "hard";
  rowTopic?: string;
  rowSubTopic?: string;
  examHistory?: ExamHistoryEntry[];
  questionClassification?: QuestionClassification;
  isPYQ?: boolean;
  exam?: string;
  year?: string;
  status: "valid" | "warning" | "error";
  errorMsg?: string;
  selected: boolean;
}

export const ExcelCsvQuestionImporter: React.FC<ExcelCsvQuestionImporterProps> = ({
  subjects,
  chapters,
  initialSubjectId,
  initialChapterId,
  initialTopicId,
  initialSubTopicId,
  onClose,
  onImportQuestions,
  fullScreen = false,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = React.useState<string>(initialSubjectId || subjects[0]?.id || "");
  const [selectedChapterId, setSelectedChapterId] = React.useState<string>(initialChapterId || "");
  const [selectedTopicId, setSelectedTopicId] = React.useState<string>(initialTopicId || "");
  const [selectedSubTopicId, setSelectedSubTopicId] = React.useState<string>(initialSubTopicId || "");
  const [newTopicName, setNewTopicName] = React.useState<string>("");
  const [isCustomTopic, setIsCustomTopic] = React.useState<boolean>(false);
  const [localCreatedSubTopics, setLocalCreatedSubTopics] = React.useState<SubTopic[]>([]);
  const [showAddSubTopicInput, setShowAddSubTopicInput] = React.useState<boolean>(false);
  const [newSubTopicTitle, setNewSubTopicTitle] = React.useState<string>("");
  const [isSavingNewSubTopic, setIsSavingNewSubTopic] = React.useState<boolean>(false);

  const [parsedRows, setParsedRows] = React.useState<ParsedRow[]>([]);
  const [fileName, setFileName] = React.useState<string>("");
  const [rawText, setRawText] = React.useState<string>("");
  const [importMode, setImportMode] = React.useState<"file" | "paste">("file");
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  // Available chapters for selected subject
  const availableChapters = React.useMemo(() => {
    return chapters.filter(c => !selectedSubjectId || c.subjectId === selectedSubjectId);
  }, [chapters, selectedSubjectId]);

  React.useEffect(() => {
    if (availableChapters.length > 0 && (!selectedChapterId || !availableChapters.some(c => c.id === selectedChapterId))) {
      setSelectedChapterId(availableChapters[0].id);
    }
  }, [availableChapters, selectedChapterId]);

  // Selected chapter object
  const selectedChapter = React.useMemo(() => {
    return chapters.find(c => c.id === selectedChapterId);
  }, [chapters, selectedChapterId]);

  // Available topics for selected chapter
  const availableTopics = React.useMemo(() => {
    return selectedChapter?.topics || [];
  }, [selectedChapter]);

  const selectedTopic = React.useMemo(() => {
    if (isCustomTopic || !selectedTopicId || selectedTopicId === "new_topic") return undefined;
    const baseTopic = availableTopics.find((t) => t.id === selectedTopicId);
    if (!baseTopic) return undefined;
    const extraSubs = localCreatedSubTopics.filter((st) => st.topicId === baseTopic.id);
    if (extraSubs.length === 0) return baseTopic;
    const mergedMap = new Map<string, SubTopic>();
    (baseTopic.subTopics || []).forEach((st) => { if (st?.id) mergedMap.set(st.id, st); });
    extraSubs.forEach((st) => { if (st?.id) mergedMap.set(st.id, st); });
    return { ...baseTopic, subTopics: Array.from(mergedMap.values()) };
  }, [availableTopics, selectedTopicId, isCustomTopic, localCreatedSubTopics]);

  const availableSubTopics = React.useMemo(() => {
    return selectedTopic?.subTopics || [];
  }, [selectedTopic]);

  React.useEffect(() => {
    if (availableTopics.length > 0) {
      if (!selectedTopicId || selectedTopicId === "new_topic" || !availableTopics.some(t => t.id === selectedTopicId)) {
        const latestTopic = getLatestTopicForChapter(availableTopics) || availableTopics[0];
        setSelectedTopicId(latestTopic.id);
        setIsCustomTopic(false);
        const latestSub = getLatestSubTopicForTopic(latestTopic, localCreatedSubTopics);
        setSelectedSubTopicId(latestSub ? latestSub.id : "");
      }
    } else {
      setSelectedTopicId("new_topic");
      setIsCustomTopic(true);
      setSelectedSubTopicId("");
      if (!newTopicName && selectedChapter) {
        setNewTopicName(`${selectedChapter.title || selectedChapter.hindiTitle} - Topic 1`);
      }
    }
  }, [availableTopics, selectedChapter]);

  React.useEffect(() => {
    if (selectedSubTopicId && !availableSubTopics.some((st) => st.id === selectedSubTopicId)) {
      setSelectedSubTopicId("");
    }
  }, [availableSubTopics, selectedSubTopicId]);

  const handleCreateSubTopic = async () => {
    const title = newSubTopicTitle.trim();
    if (!title) {
      triggerAdminToast("Please enter a Sub-Topic name.", "error");
      return;
    }
    if (!selectedTopicId || selectedTopicId === "new_topic" || isCustomTopic) {
      triggerAdminToast("Please select an existing Topic first before creating a Sub-Topic.", "error");
      return;
    }
    setIsSavingNewSubTopic(true);
    try {
      const subTopicId = `subtopic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newSubTopic: SubTopic = {
        id: subTopicId,
        topicId: selectedTopicId,
        chapterId: selectedChapterId,
        subjectId: selectedSubjectId || selectedChapter?.subjectId || undefined,
        title,
        hindiTitle: title,
        number: availableSubTopics.length + 1,
        questions: [],
        isUserAdded: true,
      };
      const res = await saveSubTopicToSupabase(newSubTopic);
      const savedSubTopic: SubTopic = {
        ...newSubTopic,
        syncStatus: res.cloudSynced ? "synced" : "pending",
      };
      const store = loadUserQuestionsStore();
      const nextStore = addSubTopic(store, savedSubTopic, selectedTopicId);
      saveUserQuestionsStore(nextStore);
      setLocalCreatedSubTopics((prev) => [...prev.filter((st) => st.id !== subTopicId), savedSubTopic]);
      setSelectedSubTopicId(subTopicId);
      setNewSubTopicTitle("");
      setShowAddSubTopicInput(false);
      triggerAdminToast("success", "Sub-Topic Created", `"${title}" is ready.`);
    } catch (err: any) {
      triggerAdminToast("error", "Sub-Topic Error", err?.message || "Failed to create Sub-Topic.");
    } finally {
      setIsSavingNewSubTopic(false);
    }
  };

  // Download Sample CSV
  const handleDownloadSample = () => {
    const csvContent = 
`Question,Option A,Option B,Option C,Option D,Option E,Correct Answer,Explanation,Difficulty,Topic,Sub-Topic
"Which fort in Rajasthan is included in the UNESCO World Heritage list?","Amer Fort","Taragarh Fort","Mehrangarh Fort","Lohagarh Fort","Question not attempted","A","Amer, Kumbhalgarh, Gagron, Jaisalmer, Ranthambore, and Chittorgarh forts were inscribed on the UNESCO list in 2013.","medium","Major Historical Forts","UNESCO Sites"
"Which river is popularly referred to as 'Arjun\\'s Ganga'?","Banganga","Kothari","Bedach","Ruparel","Question not attempted","A","The Banganga river originates from Bairath hills and is also called Arjun\\'s Ganga.","easy","Major Rivers & Drainage",""
"Who served as the Political Agent of Kota during the 1857 revolt?","Major Burton","Captain Heathcote","Colonel Holmes","Captain Showers","Question not attempted","A","Major Burton was the political agent in Kota during the 1857 uprising.","medium","1857 Revolution",""`;

    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "disha_2020_sample_mcqs.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Robust CSV/TSV parser supporting quotes and Devnagari Hindi
  const parseDelimitedData = (text: string) => {
    if (!text.trim()) return [];

    // Determine delimiter (comma or tab)
    const firstLine = text.trim().split("\n")[0];
    const delimiter = firstLine.includes("\t") ? "\t" : ",";

    const lines: string[] = [];
    let insideQuotes = false;
    let currentLine = "";

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const nextChar = text[i + 1];

      if (char === '"' || char === "'") {
        if (insideQuotes && nextChar === char) {
          currentLine += char;
          i++; // skip escaped quote
        } else {
          insideQuotes = !insideQuotes;
        }
      } else if ((char === '\r' || char === '\n') && !insideQuotes) {
        if (char === '\r' && nextChar === '\n') i++;
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = "";
      } else {
        currentLine += char;
      }
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    if (lines.length < 2) return [];

    // Split fields function supporting RFC-4180 escaped quotes
    const splitRow = (rowStr: string): string[] => {
      const fields: string[] = [];
      let inQuote = false;
      let curField = "";
      for (let i = 0; i < rowStr.length; i++) {
        const c = rowStr[i];
        if (c === '"') {
          if (inQuote && i + 1 < rowStr.length && rowStr[i + 1] === '"') {
            curField += '"';
            i++; // skip escaped double quote
          } else {
            inQuote = !inQuote;
          }
        } else if (c === delimiter && !inQuote) {
          fields.push(curField.trim());
          curField = "";
        } else {
          curField += c;
        }
      }
      fields.push(curField.trim());
      return fields.map(f => f.replace(/^["']|["']$/g, "").replace(/""/g, '"').trim());
    };

    const header = splitRow(lines[0]).map(h => h.toLowerCase());
    
    // Find column indexes
    const findIndex = (aliases: string[]) => {
      return header.findIndex(h => aliases.some(a => h.includes(a)));
    };

    const qIdx = findIndex(["question", "text", "प्रश्न", "सवाल"]);
    const optAIdx = findIndex(["option a", "option 1", "opt a", "opt 1", "विकल्प 1", "विकल्प a"]);
    const optBIdx = findIndex(["option b", "option 2", "opt b", "opt 2", "विकल्प 2", "विकल्प b"]);
    const optCIdx = findIndex(["option c", "option 3", "opt c", "opt 3", "विकल्प 3", "विकल्प c"]);
    const optDIdx = findIndex(["option d", "option 4", "opt d", "opt 4", "विकल्प 4", "विकल्प d"]);
    const optEIdx = findIndex(["option e", "option 5", "opt e", "opt 5", "अनुत्तरित"]);
    const ansIdx = findIndex(["answer", "correct", "उत्तर", "सही"]);
    const expIdx = findIndex(["explanation", "solution", "व्याख्या", "हल"]);
    const diffIdx = findIndex(["difficulty", "कठिनाई", "level"]);
    const subTopicIdx = findIndex(["subtopic", "sub_topic", "subtopic_title", "sub-topic", "सब-टॉपिक", "सब टॉपिक"]);
    const topicIdx = header.findIndex((h, idx) =>
      idx !== subTopicIdx && ["topic", "टॉपिक", "प्रकरण"].some((a) => h.includes(a))
    );
    const examIdx = findIndex(["exam", "परीक्षा", "examhistory"]);
    const yearIdx = findIndex(["year", "वर्ष"]);

    const rows: ParsedRow[] = [];

    for (let i = 1; i < lines.length; i++) {
      const rawCells = splitRow(lines[i]);
      if (rawCells.length < 4) continue;

      let qText = "";
      let opts: string[] = [];
      let correct = -1;
      let explanation = "";
      let difficulty: "easy" | "medium" | "hard" = "medium";
      let rowTopic = "";
      let rowSubTopic = "";
      let rowExam = "";
      let rowYear = "";

      // If recognized headers
      if (qIdx !== -1 && optAIdx !== -1) {
        qText = rawCells[qIdx] || "";
        const a = rawCells[optAIdx] || "";
        const b = rawCells[optBIdx] || "";
        const c = rawCells[optCIdx] || "";
        const d = rawCells[optDIdx] || "";
        const e = optEIdx !== -1 ? rawCells[optEIdx] : "";
        opts = [a, b, c, d];
        if (e && e.trim()) opts.push(e.trim());

        const ansRaw = ansIdx !== -1 ? (rawCells[ansIdx] || "").trim().toUpperCase() : "";
        if (ansRaw === "A" || ansRaw === "1") correct = 0;
        else if (ansRaw === "B" || ansRaw === "2") correct = 1;
        else if (ansRaw === "C" || ansRaw === "3") correct = 2;
        else if (ansRaw === "D" || ansRaw === "4") correct = 3;
        else if (ansRaw === "E" || ansRaw === "5") correct = 4;
        else if (!isNaN(Number(ansRaw))) correct = Math.max(0, Math.min(4, Number(ansRaw) - 1));

        if (expIdx !== -1) explanation = rawCells[expIdx] || "";
        if (diffIdx !== -1) {
          const dStr = (rawCells[diffIdx] || "").toLowerCase();
          if (dStr.includes("easy") || dStr.includes("सरल")) difficulty = "easy";
          else if (dStr.includes("hard") || dStr.includes("कठिन")) difficulty = "hard";
        }
        if (topicIdx !== -1) rowTopic = rawCells[topicIdx] || "";
        if (subTopicIdx !== -1) rowSubTopic = rawCells[subTopicIdx] || "";
        if (examIdx !== -1) rowExam = rawCells[examIdx] || "";
        if (yearIdx !== -1) rowYear = rawCells[yearIdx] || "";
      } else {
        // Fallback positional:
        // 8 cols: col0=Q, col1=A, col2=B, col3=C, col4=D, col5=E, col6=Ans, col7=Exp
        // 7 cols: col0=Q, col1=A, col2=B, col3=C, col4=D, col5=Ans, col6=Exp
        qText = rawCells[0] || "";
        opts = [rawCells[1] || "", rawCells[2] || "", rawCells[3] || "", rawCells[4] || ""];
        if (rawCells.length >= 8) {
          if (rawCells[5] && rawCells[5].trim()) {
            opts.push(rawCells[5].trim());
          }
          const ansRaw = (rawCells[6] || "").trim().toUpperCase();
          if (ansRaw === "A" || ansRaw === "1") correct = 0;
          else if (ansRaw === "B" || ansRaw === "2") correct = 1;
          else if (ansRaw === "C" || ansRaw === "3") correct = 2;
          else if (ansRaw === "D" || ansRaw === "4") correct = 3;
          else if (ansRaw === "E" || ansRaw === "5") correct = 4;
          else if (!isNaN(Number(ansRaw))) correct = Math.max(0, Math.min(4, Number(ansRaw) - 1));
          explanation = rawCells[7] || "";
        } else {
          if (rawCells[5] && rawCells.length > 6) {
            const ansRaw = rawCells[5].trim().toUpperCase();
            if (ansRaw === "A" || ansRaw === "1") correct = 0;
            else if (ansRaw === "B" || ansRaw === "2") correct = 1;
            else if (ansRaw === "C" || ansRaw === "3") correct = 2;
            else if (ansRaw === "D" || ansRaw === "4") correct = 3;
            else if (ansRaw === "E" || ansRaw === "5") correct = 4;
            else if (!isNaN(Number(ansRaw))) correct = Math.max(0, Math.min(4, Number(ansRaw) - 1));
            explanation = rawCells[6] || "";
          }
        }
      }

      // Validate
      let status: "valid" | "warning" | "error" = "valid";
      let errorMsg = "";

      if (!qText.trim()) {
        status = "error";
        errorMsg = "Question text missing";
      } else if (opts.slice(0, 4).some(o => !o.trim())) {
        status = "error";
        errorMsg = "Options incomplete (need at least A-D)";
      } else if (correct < 0 || correct > opts.length - 1) {
        status = "error";
        errorMsg = "Invalid or missing correct answer (must be 1-5 or A-E)";
      } else if (!explanation.trim()) {
        status = "warning";
        errorMsg = "No explanation provided";
      }

      const examDetection = detectQuestionExams({
        text: qText,
        explanation,
        exam: rowExam || undefined,
        year: rowYear || undefined,
      });

      rows.push({
        id: `row-${i}-${Date.now()}`,
        questionText: (examDetection.cleanText || qText).trim(),
        options: opts,
        correctIndex: correct >= 0 ? correct : 0,
        explanation: (examDetection.cleanExplanation !== undefined ? examDetection.cleanExplanation : explanation) || "Explanation not available.",
        difficulty,
        rowTopic,
        rowSubTopic,
        examHistory: examDetection.examHistory,
        questionClassification: examDetection.questionClassification,
        isPYQ: examDetection.isPYQ,
        exam: examDetection.examHistory[0]?.examName || (rowExam ? rowExam.trim() : undefined),
        year: examDetection.examHistory[0]?.year !== undefined ? String(examDetection.examHistory[0].year) : (rowYear ? rowYear.trim() : undefined),
        status,
        errorMsg,
        selected: status !== "error"
      });
    }

    return rows;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validExtensions = [".csv", ".tsv", ".txt"];
    const fileExt = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
    if (!validExtensions.includes(fileExt)) {
      setStatusMessage("Invalid file type! Please upload only .csv, .tsv, or .txt files.");
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setStatusMessage("File is too large (maximum limit: 15 MB). Please reduce file size.");
      return;
    }

    setFileName(file.name);
    setIsProcessing(true);
    setStatusMessage("Reading file...");

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = parseDelimitedData(text);
        setParsedRows(parsed);
        setIsProcessing(false);
        if (parsed.length === 0) {
          setStatusMessage("No valid questions found. Check columns or download the sample CSV.");
        } else {
          const validCount = parsed.filter(p => p.status !== "error").length;
          setStatusMessage(`Found ${parsed.length} row(s); ${validCount} valid questions ready.`);
        }
      } catch (err: any) {
        setIsProcessing(false);
        setStatusMessage("Parsing error: " + err.message);
      }
    };
    reader.readAsText(file, "UTF-8");
  };

  const handlePasteProcess = () => {
    if (!rawText.trim()) return;
    setIsProcessing(true);
    const parsed = parseDelimitedData(rawText);
    setParsedRows(parsed);
    setIsProcessing(false);
    const validCount = parsed.filter(p => p.status !== "error").length;
    setStatusMessage(`Processed ${parsed.length} rows; ${validCount} valid questions detected.`);
  };

  const handleToggleRow = (id: string) => {
    setParsedRows(prev => prev.map(r => r.id === id ? { ...r, selected: !r.selected } : r));
  };

  const handleSelectAll = (select: boolean) => {
    setParsedRows(prev => prev.map(r => r.status === "error" ? r : { ...r, selected: select }));
  };

  const handleCommitImport = () => {
    const toImport = parsedRows.filter(r => r.selected && r.status !== "error");
    if (toImport.length === 0) {
      triggerAdminToast("No valid questions selected for import.", "error");
      return;
    }
    if (!selectedChapterId) {
      triggerAdminToast("Please select a target Chapter before importing.", "error");
      return;
    }

    let finalTopicId = selectedTopicId;
    let newCreatedTopic: Topic | undefined;

    // Handle new topic creation
    if (isCustomTopic || selectedTopicId === "new_topic") {
      const topicTitle = newTopicName.trim() || `${selectedChapter?.title || selectedChapter?.hindiTitle || "Chapter"} - New Topic`;
      finalTopicId = `topic-${Date.now()}`;
      newCreatedTopic = {
        id: finalTopicId,
        chapterId: selectedChapterId,
        subjectId: selectedSubjectId,
        title: topicTitle,
        hindiTitle: topicTitle,
        questions: [],
        questionCount: toImport.length,
        isUserAdded: true
      };
    } else if (!finalTopicId) {
      finalTopicId = availableTopics[0]?.id || `topic-${Date.now()}`;
    }

    const newQuestions: Question[] = toImport.map((row, idx) => {
      const rawSubCell = row.rowSubTopic?.trim() || "";
      const matchedSubTopic = rawSubCell
        ? resolveSubTopicFromRow(selectedTopic, rawSubCell)
        : null;
      const effectiveSubTopicId = rawSubCell
        ? matchedSubTopic?.id
        : (selectedSubTopicId ? selectedSubTopicId : undefined);
      return {
        id: `q-csv-${Date.now()}-${idx}`,
        subjectId: selectedSubjectId || undefined,
        chapterId: selectedChapterId,
        topicId: finalTopicId,
        ...(effectiveSubTopicId ? { subtopicId: effectiveSubTopicId } : {}),
        text: row.questionText,
        options: row.options,
        correctIndex: row.correctIndex,
        explanation: row.explanation,
        difficulty: row.difficulty || "medium",
        examHistory: row.examHistory,
        questionClassification: row.questionClassification,
        isPYQ: row.isPYQ,
        exam: row.exam,
        year: row.year,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isUserAdded: true,
        importBatchId: `csv-import-${Date.now()}`
      };
    });

    onImportQuestions(newQuestions, newCreatedTopic);
    onClose();
  };

  const validCount = parsedRows.filter(r => r.status !== "error").length;
  const selectedCount = parsedRows.filter(r => r.selected && r.status !== "error").length;

  return (
    <div className="admin-studio fixed inset-0 z-[230] flex flex-col w-full h-[100dvh] bg-[#FAF9F7] overflow-hidden" data-fullscreen={fullScreen ? "true" : "false"}>
      <div className="bg-[#FAF9F7] w-full h-full flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-[22px] sm:px-6 lg:px-8 pt-[calc(0.875rem+env(safe-area-inset-top,0px))] pb-4 border-b-[0.75px] border-[#E8E5DF] flex items-center justify-between gap-3 shrink-0 bg-[#FAF9F7]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-[14px] bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="as-headline-sm text-[#111110] flex items-center gap-2 flex-wrap">
                <span className="truncate">Excel &amp; CSV Question Importer</span>
                <span className="as-eyebrow bg-[#EAF2EF] text-[#093E30] px-2.5 py-0.5 rounded-full shrink-0">Fast Bulk MCQ</span>
              </h2>
              <p className="as-body-sm text-[#7D7C76] truncate">
                Bulk upload MCQs from Excel (.csv, .tsv) with Topic Mapping &amp; RPSC 5-option support
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 rounded-full bg-[#F1EFEA] text-[#4A4A46] hover:text-[#111110] hover:bg-[#E8E5DF] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target Destination: Subject -> Chapter -> Topic -> Sub-Topic Selector */}
        <div className="p-4 sm:p-6 space-y-4 shrink-0 border-b border-[#F1EFEA]">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Column 1: Subject */}
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-[#7D7C76] mb-1.5 flex items-center justify-between">
                <span>1. Target Subject</span>
              </label>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-bold text-[#111110] focus:outline-hidden focus:ring-2 focus:ring-[#0E5A46] cursor-pointer"
              >
                {subjects.map(s => (
                  <option key={s.id} value={s.id}>{s.name || s.hindiName}</option>
                ))}
              </select>
            </div>

            {/* Column 2: Chapter */}
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-[#7D7C76] mb-1.5 flex items-center justify-between">
                <span>2. Target Chapter</span>
                <span className="text-[#0E5A46] font-bold">{availableChapters.length}</span>
              </label>
              <select
                value={selectedChapterId}
                onChange={(e) => {
                  const nextChId = e.target.value;
                  setSelectedChapterId(nextChId);
                  const nextCh = chapters.find((c) => c.id === nextChId);
                  const latestTopic = getLatestTopicForChapter(nextCh?.topics || []);
                  if (latestTopic) {
                    setIsCustomTopic(false);
                    setSelectedTopicId(latestTopic.id);
                    const latestSub = getLatestSubTopicForTopic(latestTopic, localCreatedSubTopics);
                    setSelectedSubTopicId(latestSub ? latestSub.id : "");
                  } else {
                    setSelectedTopicId("new_topic");
                    setIsCustomTopic(true);
                    setSelectedSubTopicId("");
                  }
                }}
                className="w-full px-3.5 py-2.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-bold text-[#111110] focus:outline-hidden focus:ring-2 focus:ring-[#0E5A46] cursor-pointer"
              >
                {availableChapters.map(c => (
                  <option key={c.id} value={c.id}>{c.title || c.hindiTitle}</option>
                ))}
              </select>
            </div>

            {/* Column 3: Topic */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] font-black uppercase tracking-wider text-[#7D7C76]">
                  3. Target Topic
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomTopic(!isCustomTopic);
                    setShowAddSubTopicInput(false);
                    if (!isCustomTopic) {
                      setSelectedTopicId("new_topic");
                      setSelectedSubTopicId("");
                    } else if (availableTopics.length > 0) {
                      const latestTopic = getLatestTopicForChapter(availableTopics) || availableTopics[0];
                      setSelectedTopicId(latestTopic.id);
                      const latestSub = getLatestSubTopicForTopic(latestTopic, localCreatedSubTopics);
                      setSelectedSubTopicId(latestSub ? latestSub.id : "");
                    }
                  }}
                  className="text-[10px] font-bold text-[#0E5A46] hover:underline cursor-pointer flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" />
                  <span>{isCustomTopic ? "Choose Existing" : "New Topic"}</span>
                </button>
              </div>

              {!isCustomTopic ? (
                <select
                  value={selectedTopicId}
                  onChange={(e) => {
                    setShowAddSubTopicInput(false);
                    if (e.target.value === "new_topic") {
                      setIsCustomTopic(true);
                      setSelectedTopicId("new_topic");
                      setSelectedSubTopicId("");
                    } else {
                      const nextTopicId = e.target.value;
                      setSelectedTopicId(nextTopicId);
                      const chosenTopic = availableTopics.find((t) => t.id === nextTopicId);
                      const latestSub = getLatestSubTopicForTopic(chosenTopic, localCreatedSubTopics);
                      setSelectedSubTopicId(latestSub ? latestSub.id : "");
                    }
                  }}
                  className="w-full px-3.5 py-2.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-bold text-[#111110] focus:outline-hidden focus:ring-2 focus:ring-[#0E5A46] cursor-pointer"
                >
                  {availableTopics.map(t => (
                    <option key={t.id} value={t.id}>{t.title || t.hindiTitle}</option>
                  ))}
                  <option value="new_topic">+ Create New Topic...</option>
                </select>
              ) : (
                <div>
                  <input
                    type="text"
                    value={newTopicName}
                    onChange={(e) => setNewTopicName(e.target.value)}
                    placeholder="New Topic Name (e.g. Major Rivers & Lakes)..."
                    className="w-full px-3 py-2 bg-[#EAF2EF]/50 border-2 border-[#C9DDD5] rounded-xl text-xs font-bold text-[#111110] focus:outline-hidden focus:ring-2 focus:ring-[#0E5A46]"
                  />
                </div>
              )}
            </div>

            {/* Column 4: Sub-Topic (Optional) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] font-black uppercase tracking-wider text-[#7D7C76]">
                  4. Sub-Topic (Optional)
                </label>
                {!isCustomTopic && selectedTopicId && selectedTopicId !== "new_topic" && (
                  <button
                    type="button"
                    onClick={() => setShowAddSubTopicInput((v) => !v)}
                    className="text-[10px] font-bold text-[#0E5A46] hover:underline cursor-pointer flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{showAddSubTopicInput ? "Cancel" : "New Sub-Topic"}</span>
                  </button>
                )}
              </div>

              {showAddSubTopicInput && !isCustomTopic ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newSubTopicTitle}
                    onChange={(e) => setNewSubTopicTitle(e.target.value)}
                    placeholder="New Sub-Topic name..."
                    className="flex-1 min-w-0 px-3 py-2 bg-[#EAF2EF]/50 border-2 border-[#C9DDD5] rounded-xl text-xs font-bold text-[#111110] focus:outline-hidden focus:ring-2 focus:ring-[#0E5A46]"
                  />
                  <button
                    type="button"
                    onClick={handleCreateSubTopic}
                    disabled={isSavingNewSubTopic}
                    className="px-2.5 py-2 bg-[#0E5A46] hover:bg-[#093E30] disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0"
                  >
                    {isSavingNewSubTopic ? "..." : "Add"}
                  </button>
                </div>
              ) : (
                <select
                  value={selectedSubTopicId}
                  disabled={isCustomTopic || !selectedTopicId || selectedTopicId === "new_topic"}
                  onChange={(e) => setSelectedSubTopicId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-bold text-[#111110] focus:outline-hidden focus:ring-2 focus:ring-[#0E5A46] cursor-pointer disabled:opacity-50"
                >
                  <option value="">None (General Topic MCQs)</option>
                  {availableSubTopics.map((st) => (
                    <option key={st.id} value={st.id}>
                      {getSubTopicDisplayName(st)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
            <div className="flex items-center gap-1.5 bg-[#F1EFEA] p-1 rounded-xl">
              <button
                onClick={() => setImportMode("file")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-ui cursor-pointer ${
 importMode === "file" ? "bg-white text-[#111110]" : "text-[#7D7C76] hover:text-[#111110]"
 }`}
              >
                Upload File (.csv / .tsv)
              </button>
              <button
                onClick={() => setImportMode("paste")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-ui cursor-pointer ${
 importMode === "paste" ? "bg-white text-[#111110]" : "text-[#7D7C76] hover:text-[#111110]"
 }`}
              >
                Paste Table Text
              </button>
            </div>

            <button
              onClick={handleDownloadSample}
              className="flex items-center gap-1.5 text-xs font-bold text-[#0E5A46] hover:text-[#093E30] hover:underline cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Sample CSV Template (With Topic Column)</span>
            </button>
          </div>
        </div>

        {/* Input Area */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {importMode === "file" ? (
            <div className="border-2 border-dashed border-[#E8E5DF] hover:border-[#0E5A46] rounded-[20px] p-6 text-center transition-[border-color,background-color,box-shadow,transform] bg-[#FAF9F7]/50">
              <input
                type="file"
                id="excel-csv-file-input"
                accept=".csv,.tsv,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
              <label htmlFor="excel-csv-file-input" className="cursor-pointer flex flex-col items-center">
                <Upload className="w-10 h-10 text-[#0E5A46] mb-2" />
                <span className="text-sm font-bold text-[#111110]">
                  {fileName ? fileName : "Click to select or drag CSV file"}
                </span>
                <span className="text-xs text-[#AAA8A1] mt-1">
                  Supports UTF-8 CSV, Tab-separated TSV, or plain exported tables
                </span>
              </label>
            </div>
          ) : (
            <div className="space-y-2">
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste CSV or Tab-separated table data here (including header row: Question, Option A, Option B, Option C, Option D, Answer, Explanation, Topic)..."
                rows={5}
                className="w-full p-3 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-[20px] text-xs font-mono text-[#111110] focus:outline-hidden focus:ring-2 focus:ring-[#0E5A46]"
              />
              <button
                onClick={handlePasteProcess}
                disabled={!rawText.trim() || isProcessing}
                className="px-4 py-2 bg-[#0E5A46] hover:bg-[#093E30] text-white rounded-xl text-xs font-bold transition-ui disabled:opacity-50 cursor-pointer"
              >
                Process Pasted Data
              </button>
            </div>
          )}

          {statusMessage && (
            <div className="text-xs font-bold text-[#4A4A46] flex items-center gap-2 bg-[#F1EFEA] p-2.5 rounded-xl">
              <HelpCircle className="w-4 h-4 text-[#0E5A46] shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Parsed Preview Table */}
          {parsedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-[#4A4A46] uppercase tracking-wider">
                    Parsed Questions ({parsedRows.length})
                  </span>
                  <span className="text-xs font-bold text-[#0E5A46] bg-[#EAF2EF] px-2 py-0.5 rounded-full">
                    {validCount} Ready
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <button
                    onClick={() => handleSelectAll(true)}
                    className="text-[#0E5A46] hover:underline font-bold cursor-pointer"
                  >
                    Select All Valid
                  </button>
                  <span className="text-[#E6E3DC]">|</span>
                  <button
                    onClick={() => handleSelectAll(false)}
                    className="text-[#7D7C76] hover:underline font-bold cursor-pointer"
                  >
                    Deselect All
                  </button>
                </div>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-label="Imported questions preview table"
                className="border-[0.75px] border-[#E8E5DF] rounded-[20px] overflow-auto max-h-72 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E5A46]"
              >
                <table className="w-full min-w-[540px] text-left text-xs border-collapse">
                  <thead className="bg-[#F1EFEA] text-[#4A4A46] font-bold sticky top-0 z-10">
                    <tr>
                      <th className="p-2.5 w-10 text-center">Sel</th>
                      <th className="p-2.5 w-12">#</th>
                      <th className="p-2.5">Question & Options</th>
                      <th className="p-2.5 w-20 text-center">Ans</th>
                      <th className="p-2.5 w-28">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFEA]">
                    {parsedRows.map((r, idx) => (
                      <tr 
                        key={r.id} 
                        className={`hover:bg-[#FAF9F7] transition-colors ${
 r.status === "error" ? "bg-[#FCEEEB]/50" : ""
 }`}
                      >
                        <td className="p-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={r.selected}
                            disabled={r.status === "error"}
                            onChange={() => handleToggleRow(r.id)}
                            className="rounded text-[#0E5A46] focus:ring-[#0E5A46] cursor-pointer"
                          />
                        </td>
                        <td className="p-2.5 font-bold text-[#AAA8A1]">{idx + 1}</td>
                        <td className="p-2.5">
                          <div className="font-bold text-[#111110] line-clamp-2">
                            {r.questionText}
                          </div>
                          <div className="text-[10px] text-[#7D7C76] mt-1 flex flex-wrap gap-1.5 items-center">
                            {r.options.map((opt, oIdx) => (
                              <span 
                                key={oIdx} 
                                className={`px-1.5 py-0.5 rounded ${
 oIdx === r.correctIndex 
 ? "bg-[#EAF2EF] text-[#093E30] font-black" 
 : "bg-[#F1EFEA] text-[#4A4A46]"
 }`}
                              >
                                {String.fromCharCode(65 + oIdx)}: {opt.slice(0, 20)}
                              </span>
                            ))}
                            {r.rowTopic && (
                              <span className="px-1.5 py-0.5 rounded bg-[#EAF2EF] text-[#0E5A46] font-bold">
                                📌 {r.rowTopic}
                              </span>
                            )}
                            {r.rowSubTopic && r.rowSubTopic.trim() && (
                              resolveSubTopicFromRow(selectedTopic, r.rowSubTopic) ? (
                                <span className="px-1.5 py-0.5 rounded bg-[#EAF2EF] text-[#093E30] font-bold">
                                  ↳ {r.rowSubTopic}
                                </span>
                              ) : (
                                <span
                                  className="px-1.5 py-0.5 rounded bg-[#FBF2E1] text-[#9E6312] border border-[#E8D5B0]/60 font-bold"
                                  title="This Sub-Topic name does not match any Sub-Topic under the selected Topic and will be imported unassigned."
                                >
                                  ⚠ Unmatched Sub-Topic: {r.rowSubTopic} (will import unassigned)
                                </span>
                              )
                            )}
                          </div>
                        </td>
                        <td className="p-2.5 text-center font-black">
                          <span className="px-2 py-1 rounded bg-[#F1EFEA] text-[#111110]">
                            {String.fromCharCode(65 + r.correctIndex)}
                          </span>
                        </td>
                        <td className="p-2.5">
                          {r.status === "valid" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E5A46]">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                            </span>
                          ) : r.status === "warning" ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#9E6312]" title={r.errorMsg}>
                              <AlertCircle className="w-3.5 h-3.5" /> No Expl.
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#B8422B]" title={r.errorMsg}>
                              <AlertCircle className="w-3.5 h-3.5" /> Error
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-6 border-t border-[#F1EFEA] flex items-center justify-between shrink-0 bg-[#FAF9F7]/50">
          <div className="text-xs text-[#7D7C76]">
            Selected: <strong className="text-[#111110]">{selectedCount}</strong> questions
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-[#4A4A46] hover:bg-[#E8E5DF] transition-ui cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleCommitImport}
              disabled={selectedCount === 0}
              className="px-5 py-2.5 rounded-xl text-xs font-black bg-[#0E5A46] hover:bg-[#093E30] text-white transition-ui active:scale-95 disabled:opacity-50 cursor-pointer flex items-center gap-2"
            >
              <Upload className="w-4 h-4" />
              <span>Import {selectedCount} MCQs</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
