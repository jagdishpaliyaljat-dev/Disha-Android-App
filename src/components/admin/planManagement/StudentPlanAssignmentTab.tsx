import React, { useState } from "react";
import {
  Search,
  UserCheck,
  UserX,
  Crown,
  Calendar,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  HelpCircle,
  Plus,
  RefreshCw,
  Wallet,
  FileText,
} from "lucide-react";
import { StudentPlanAssignment, SubscriptionPlan } from "../../../types/planManagement";
import {
  searchStudentAccounts,
  assignStudentPlan,
  extendStudentPlan,
  revokeStudentPlan,
  refundStudentPlan,
} from "../../../services/payment/planManagementService";
import { triggerHaptic, playClickSound } from "../../../utils/audioFeedback";

interface StudentPlanAssignmentTabProps {
  plans: SubscriptionPlan[];
  adminEmail?: string;
}

export const StudentPlanAssignmentTab: React.FC<StudentPlanAssignmentTabProps> = ({
  plans,
  adminEmail = "admin",
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [students, setStudents] = useState<StudentPlanAssignment[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<StudentPlanAssignment | null>(null);

  // Form states
  const [grantPlanId, setGrantPlanId] = useState("monthly");
  const [grantDays, setGrantDays] = useState(30);
  const [grantNotes, setGrantNotes] = useState("Admin manual grant");
  const [extendDays, setExtendDays] = useState(30);
  const [refundOrderId, setRefundOrderId] = useState("");
  const [refundNotes, setRefundNotes] = useState("Student requested cancellation");

  const [activeActionModal, setActiveActionModal] = useState<"grant" | "extend" | "revoke" | "refund" | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    triggerHaptic("light");
    try {
      const results = await searchStudentAccounts(searchQuery);
      setStudents(results);
      if (results.length === 0) {
        showToast("कोई छात्र नहीं मिला। कृपया ईमेल या फ़ोन नंबर जाँचें।", "error");
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleExecuteGrant = async () => {
    if (!selectedStudent) return;
    setIsProcessing(true);
    triggerHaptic("medium");
    playClickSound();

    const res = await assignStudentPlan(
      selectedStudent.userId,
      grantPlanId,
      Number(grantDays),
      grantNotes,
      adminEmail
    );
    setIsProcessing(false);

    if (res.success) {
      showToast(`${selectedStudent.displayName} को VIP प्लान सफलतापूर्वक सौंपा गया!`, "success");
      setActiveActionModal(null);
      handleSearch();
    } else {
      showToast(`त्रुटि: ${res.error}`, "error");
    }
  };

  const handleExecuteExtend = async () => {
    if (!selectedStudent) return;
    setIsProcessing(true);
    triggerHaptic("medium");
    playClickSound();

    const res = await extendStudentPlan(selectedStudent.userId, Number(extendDays), `Admin extended: +${extendDays} days`);
    setIsProcessing(false);

    if (res.success) {
      showToast(`प्लान की वैधता +${extendDays} दिन बढ़ा दी गई है!`, "success");
      setActiveActionModal(null);
      handleSearch();
    } else {
      showToast(`त्रुटि: ${res.error}`, "error");
    }
  };

  const handleExecuteRevoke = async () => {
    if (!selectedStudent) return;
    setIsProcessing(true);
    triggerHaptic("medium");
    playClickSound();

    const res = await revokeStudentPlan(selectedStudent.userId, "Admin manual downgrade to Free");
    setIsProcessing(false);

    if (res.success) {
      showToast(`उपयोगकर्ता को सफलतापूर्वक मुफ़्त प्लान में डाउनग्रेड कर दिया गया।`, "success");
      setActiveActionModal(null);
      handleSearch();
    } else {
      showToast(`त्रुटि: ${res.error}`, "error");
    }
  };

  const handleExecuteRefund = async () => {
    if (!selectedStudent || !refundOrderId.trim()) {
      showToast("Order ID अनिवार्य है", "error");
      return;
    }
    setIsProcessing(true);
    triggerHaptic("medium");
    playClickSound();

    const res = await refundStudentPlan(selectedStudent.userId, refundOrderId.trim(), refundNotes);
    setIsProcessing(false);

    if (res.success) {
      showToast(`रिफंड प्रोसेस हो गया और VIP पास रद्द कर दिया गया।`, "success");
      setActiveActionModal(null);
      handleSearch();
    } else {
      showToast(`त्रुटि: ${res.error}`, "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Search Header */}
      <div className="p-6 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <h2 className="text-base font-bold text-slate-800 dark:text-white mb-1">
          छात्र प्लान असाइनमेंट व मैनुअल ग्रांट (Student Plan Assignment & Control)
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          किसी भी छात्र को ईमेल, नाम या फोन से खोजें और उन्हें VIP प्लान सौंपें, वैधता बढ़ाएं, या रिफंड/डाउनग्रेड करें।
        </p>

        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ईमेल, पूरा नाम, या फ़ोन नंबर लिखें..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching}
            className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shadow-md shadow-violet-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {isSearching ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>खोजें</span>
          </button>
        </form>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-[20px] border flex items-center gap-2 text-xs font-bold animate-in fade-in ${
            feedback.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
              : "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400"
          }`}
        >
          {feedback.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Results List */}
      <div className="space-y-3">
        {students.map((student) => {
          const isVip = student.isPremium;
          const expiryDateStr = student.expiresAt
            ? new Date(student.expiresAt).toLocaleDateString("hi-IN", {
                year: "numeric",
                month: "short",
                day: "numeric",
              })
            : null;

          return (
            <div
              key={student.userId}
              className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`p-3 rounded-[20px] shrink-0 ${
                    isVip
                      ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      : "bg-slate-100 dark:bg-white/5 text-slate-500"
                  }`}
                >
                  <Crown className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                      {student.displayName}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isVip
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                          : student.status === "expired"
                          ? "bg-rose-500/10 text-rose-500"
                          : "bg-slate-100 dark:bg-white/10 text-slate-500"
                      }`}
                    >
                      {isVip ? `👑 ${student.currentPlanName}` : student.status === "expired" ? "समाप्त (Expired)" : "मुफ़्त (Free)"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {student.email} {student.phone && `• ${student.phone}`}
                  </p>
                  {expiryDateStr && (
                    <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>वैधता समाप्ति: {expiryDateStr}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                <button
                  onClick={() => {
                    setSelectedStudent(student);
                    setActiveActionModal("grant");
                  }}
                  className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {isVip ? "प्लान बदलें" : "+ VIP प्लान दें"}
                </button>

                {isVip && (
                  <>
                    <button
                      onClick={() => {
                        setSelectedStudent(student);
                        setActiveActionModal("extend");
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold cursor-pointer transition-colors"
                    >
                      + वैधता बढ़ाएं
                    </button>
                    <button
                      onClick={() => {
                        setSelectedStudent(student);
                        setActiveActionModal("revoke");
                      }}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-rose-500/10 hover:text-rose-600 text-slate-500 text-xs font-bold cursor-pointer transition-colors"
                    >
                      प्लान हटाएं
                    </button>
                    <button
                      onClick={() => {
                        setSelectedStudent(student);
                        setActiveActionModal("refund");
                      }}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 text-xs font-bold cursor-pointer transition-colors"
                    >
                      रिफंड (Refund)
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Action Modals */}
      {activeActionModal && selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-white dark:bg-[#1B1536] rounded-3xl border border-slate-200 dark:border-[#31275E] p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-800 dark:text-white">
              {activeActionModal === "grant" && `VIP प्लान असाइन करें: ${selectedStudent.displayName}`}
              {activeActionModal === "extend" && `वैधता बढ़ाएं: ${selectedStudent.displayName}`}
              {activeActionModal === "revoke" && `VIP प्लान रद्द करें: ${selectedStudent.displayName}`}
              {activeActionModal === "refund" && `रिफंड प्रोसेस करें: ${selectedStudent.displayName}`}
            </h3>

            {activeActionModal === "grant" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    प्लान चुनें (Select Plan Tier)
                  </label>
                  <select
                    value={grantPlanId}
                    onChange={(e) => {
                      setGrantPlanId(e.target.value);
                      const p = plans.find((x) => x.id === e.target.value);
                      if (p?.durationDays) setGrantDays(p.durationDays);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#251D4A] text-xs font-bold"
                  >
                    {plans
                      .filter((p) => p.type !== "free")
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.hindiName} (₹{p.amount} / {p.durationDays} दिन)
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    वैधता अवधि (दिन)
                  </label>
                  <input
                    type="number"
                    value={grantDays}
                    onChange={(e) => setGrantDays(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    व्यवस्थापक टिप्पणी (Admin Notes)
                  </label>
                  <input
                    type="text"
                    value={grantNotes}
                    onChange={(e) => setGrantNotes(e.target.value)}
                    placeholder="कारण लिखें..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs"
                  />
                </div>
              </div>
            )}

            {activeActionModal === "extend" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    अतिरिक्त दिन जोड़ें (+Days)
                  </label>
                  <div className="grid grid-cols-4 gap-2 mb-2">
                    {[7, 30, 90, 365].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setExtendDays(d)}
                        className={`py-1.5 rounded-lg text-xs font-bold ${
                          extendDays === d ? "bg-violet-600 text-white" : "bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        +{d}d
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    value={extendDays}
                    onChange={(e) => setExtendDays(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-bold"
                  />
                </div>
              </div>
            )}

            {activeActionModal === "revoke" && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                क्या आप वाकई {selectedStudent.displayName} का VIP एक्सेस वापस लेना चाहते हैं? छात्र को तुरंत Free Plan पर भेज दिया जाएगा।
              </p>
            )}

            {activeActionModal === "refund" && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Order Reference ID (अनिवार्य)
                  </label>
                  <input
                    type="text"
                    value={refundOrderId}
                    onChange={(e) => setRefundOrderId(e.target.value)}
                    placeholder="order_17..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    रिफंड कारण (Refund Reason)
                  </label>
                  <input
                    type="text"
                    value={refundNotes}
                    onChange={(e) => setRefundNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveActionModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                रद्द करें
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => {
                  if (activeActionModal === "grant") handleExecuteGrant();
                  else if (activeActionModal === "extend") handleExecuteExtend();
                  else if (activeActionModal === "revoke") handleExecuteRevoke();
                  else if (activeActionModal === "refund") handleExecuteRefund();
                }}
                className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {isProcessing ? "प्रक्रिया जारी है..." : "पुष्टि करें (Confirm)"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
