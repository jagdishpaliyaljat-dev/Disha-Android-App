import * as React from "react";
import { Copy, Check } from "lucide-react";
import { AdminModalShell } from "./AdminModalShell";
import { AdminSegmentedControl } from "./AdminSegmentedControl";

interface ImportTemplatesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TEMPLATES = {
  "Simple MCQ": {
    desc: "Covers: Factual, Concept, Definition, Application, Analytical, Odd-One-Out, Fill-in-Blanks, Synonyms/Antonyms, One-Word, Analogy, Coding-Decoding, Number Series, Ranking, Syllogism, Logical, Numerical, Formula, Percentage/Ratio, Probability, True/False, Multiple Select",
    text: "Q1. Question text here?\nA. Option A\nB. Option B\nC. Option C\nD. Option D\nAnswer: A\nExplanation: Explanation here.",
    json: JSON.stringify({
      text: "Question text here?",
      options: ["Option A", "Option B", "Option C", "Option D"],
      correctIndex: 0,
      explanation: "Explanation here.",
      questionType: "factual"
    }, null, 2),
    csv: "text,optionA,optionB,optionC,optionD,correctIndex,explanation\nQuestion text here?,Option A,Option B,Option C,Option D,0,Explanation here."
  },
  "Statement-Based": {
    desc: "Covers: Statement-Based, Multiple Statement, Correct Statement, Incorrect Statement",
    text: "Q1. Consider the following statements:\n1. Statement 1\n2. Statement 2\nWhich of the above is correct?\nA. 1 only\nB. 2 only\nC. Both 1 and 2\nD. Neither 1 nor 2\nAnswer: C\nExplanation: Explanation.",
    json: JSON.stringify({
      text: "Consider the following statements:\n1. Statement 1\n2. Statement 2",
      options: ["1 only", "2 only", "Both 1 and 2", "Neither 1 nor 2"],
      correctIndex: 2,
      explanation: "Explanation.",
      questionType: "statement_based",
      statements: ["Statement 1", "Statement 2"]
    }, null, 2),
    csv: "text,optionA,optionB,optionC,optionD,correctIndex,explanation,statements\nConsider... ,1 only,2 only,Both 1 and 2,Neither 1 nor 2,2,Explanation,Statement 1|Statement 2"
  },
  "Match the Following": {
    desc: "Covers: Match the Following, Pair-Based, Correctly/Incorrectly Matched Pairs",
    text: "Q1. Match List-I with List-II:\nList-I | List-II\nA. Item 1 | 1. X\nB. Item 2 | 2. Y\nAnswer: A-1, B-2",
    json: JSON.stringify({
      text: "Match List-I with List-II",
      options: ["A-1, B-2", "A-2, B-1", "A-1, B-3", "None"],
      correctIndex: 0,
      explanation: "Explanation.",
      questionType: "match_following",
      matchTable: { rows: [{left: "Item 1", right: "1. X"}, {left: "Item 2", right: "2. Y"}] }
    }, null, 2),
    csv: "text,optionA,optionB,optionC,optionD,correctIndex,explanation,matchTable\nMatch...,A-1,B-2,A-2,B-1,A-1,B-3,None,0,Explanation,Item 1:1. X|Item 2:2. Y"
  }
};

type TemplateTab = "Text" | "JSON" | "CSV";

export const ImportTemplatesModal: React.FC<ImportTemplatesModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = React.useState<TemplateTab>("Text");
  const [copied, setCopied] = React.useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <AdminModalShell
      open={isOpen}
      onClose={onClose}
      presentation="page"
      eyebrow="Question Importer"
      title="Import Templates"
      description="Copy a ready-made format, paste your questions into it, then import via Excel/CSV or the text parser."
      size="xl"
      zIndex={180}
      noPadding
    >
      <div className="px-5 sm:px-6 py-5 space-y-5">
        <AdminSegmentedControl<TemplateTab>
          ariaLabel="Template format"
          wrap
          options={[
            { id: "Text", label: "Text" },
            { id: "JSON", label: "JSON" },
            { id: "CSV", label: "CSV" },
          ]}
          value={activeTab}
          onChange={setActiveTab}
        />

        <div className="space-y-4">
          {Object.entries(TEMPLATES).map(([type, data]) => (
            <div key={type} className="admin-surface rounded-2xl p-4 sm:p-5">
              <h3 className="font-black admin-text-1 font-hindi text-sm">{type}</h3>
              <p className="text-xs admin-text-2 mt-1 mb-3 leading-relaxed">{data.desc}</p>
              <pre className="admin-subtle admin-text-1 border admin-border p-3.5 pr-12 text-xs sm:text-sm overflow-x-auto relative rounded-xl font-mono leading-relaxed">
                {data[activeTab.toLowerCase() as keyof typeof data]}
                <button
                  type="button"
                  aria-label={copied === type ? "Copied" : `Copy ${type} ${activeTab} template`}
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-lg admin-elevated admin-border border flex items-center justify-center admin-text-2 hover:text-[#0E5A46] cursor-pointer admin-focus transition-colors"
                  onClick={() =>
                    copyToClipboard(data[activeTab.toLowerCase() as keyof typeof data], type)
                  }
                >
                  {copied === type ? (
                    <Check className="w-4 h-4 text-[#0E5A46]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </pre>
            </div>
          ))}
        </div>
      </div>
    </AdminModalShell>
  );
};

export default ImportTemplatesModal;
