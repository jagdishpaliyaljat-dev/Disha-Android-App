import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  CheckCircle2,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  NotificationTemplate,
  NotificationCampaign,
  NotificationAdminRole,
} from '../../../types/smartNotifications';
import {
  fetchTemplates,
  saveTemplate,
  renderTemplateText,
  validateTemplateVariables,
} from '../../../services/notifications/smartNotificationService';
import { triggerHaptic } from '../../../utils/audioFeedback';
import { triggerAdminToast } from '../../../utils/adminToast';

interface TemplateLibraryTabProps {
  adminEmail?: string;
  adminRole?: NotificationAdminRole;
  readOnly?: boolean;
  onUseTemplate: (draft: Partial<NotificationCampaign>) => void;
}

export const TemplateLibraryTab: React.FC<TemplateLibraryTabProps> = ({
  adminEmail = 'admin',
  adminRole = 'super_admin',
  readOnly = false,
  onUseTemplate,
}) => {
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreator, setShowCreator] = useState(false);

  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<NotificationTemplate['category']>('study');
  const [titleHi, setTitleHi] = useState('');
  const [messageHi, setMessageHi] = useState('');

  const loadData = async () => {
    setLoading(true);
    const list = await fetchTemplates();
    setTemplates(list);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    if (!tplName.trim() || !titleHi.trim() || !messageHi.trim()) {
      triggerAdminToast('टेम्पलेट का नाम, शीर्षक व संदेश भरें', 'warning');
      return;
    }

    const res = await saveTemplate(
      {
        templateKey: `custom_${Date.now()}`,
        name: tplName.trim(),
        category: tplCategory,
        titleHi: titleHi.trim(),
        titleEn: titleHi.trim(),
        messageHi: messageHi.trim(),
        messageEn: messageHi.trim(),
      },
      adminEmail,
      adminRole
    );

    if (res.success) {
      triggerAdminToast('नया टेम्पलेट सेव हो गया!', 'success');
      setShowCreator(false);
      setTplName('');
      setTitleHi('');
      setMessageHi('');
      loadData();
    } else {
      triggerAdminToast(res.error || 'सेव करने में त्रुटि', 'error');
    }
  };

  const sampleVars = {
    student_name: 'रोहित शर्मा',
    exam_name: 'RPSC RAS / CET',
    test_name: 'मॉक टेस्ट #12',
    score: '92%',
    revision_count: '8',
    expiry_date: '31 Dec 2026',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#7045D8]" />
            पुनः प्रयोज्य टेम्पलेट लाइब्रेरी (Template Library)
          </h3>
          <p className="text-xs text-slate-500">
            डायनामिक वेरिएबल्स ({'{{student_name}}'}, {'{{exam_name}}'}, {'{{score}}'}) सहित हिंदी व अंग्रेजी टेम्पलेट्स।
          </p>
        </div>

        {!readOnly && (
          <button
            onClick={() => setShowCreator(!showCreator)}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-[#7045D8] text-white flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            {showCreator ? 'बंद करें' : 'नया टेम्पलेट'}
          </button>
        )}
      </div>

      {showCreator && !readOnly && (
        <form
          onSubmit={handleSave}
          className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-[#7045D8]/30 shadow-md space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="Template Name"
              className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />
            <select
              value={tplCategory}
              onChange={(e) => setTplCategory(e.target.value as any)}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            >
              <option value="welcome">Welcome</option>
              <option value="study">Study</option>
              <option value="revision">Revision</option>
              <option value="test">Test</option>
              <option value="exam">Exam</option>
              <option value="membership">Membership</option>
              <option value="achievement">Achievement</option>
            </select>
          </div>
          <input
            type="text"
            value={titleHi}
            onChange={(e) => setTitleHi(e.target.value)}
            placeholder="Title (e.g. स्वागत है {{student_name}}!)"
            className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
          />
          <textarea
            rows={2}
            value={messageHi}
            onChange={(e) => setMessageHi(e.target.value)}
            placeholder="Body Message with {{variables}}..."
            className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-black bg-emerald-600 text-white cursor-pointer"
          >
            टेम्पलेट सेव करें
          </button>
        </form>
      )}

      {loading ? (
        <div className="p-6 text-center text-xs text-slate-500">लोड हो रहा है...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((tpl) => {
            const check = validateTemplateVariables([tpl.titleHi, tpl.messageHi], sampleVars);
            return (
              <div
                key={tpl.id}
                className="p-4 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900 dark:text-white">{tpl.name}</span>
                    <span className="px-2 py-0.5 text-[9px] font-black rounded bg-purple-500/10 text-purple-600 uppercase">
                      {tpl.category}
                    </span>
                  </div>
                  <div className="p-3 rounded-[20px] bg-slate-50 dark:bg-slate-900/60 space-y-1">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {renderTemplateText(tpl.titleHi, sampleVars)}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {renderTemplateText(tpl.messageHi, sampleVars)}
                    </p>
                  </div>
                  {tpl.variables.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {tpl.variables.map((v) => (
                        <span key={v} className="px-1.5 py-0.5 text-[9px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {`{{${v}}}`}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    {check.valid ? 'Variables Validated' : 'Missing Sample Var'}
                  </span>
                  <button
                    onClick={() => {
                      triggerHaptic('light');
                      onUseTemplate({
                        name: tpl.name,
                        hindiTitle: tpl.titleHi,
                        title: tpl.titleEn,
                        hindiMessage: tpl.messageHi,
                        message: tpl.messageEn,
                        category: tpl.category,
                        deepLinkScreen: tpl.defaultDeepLink,
                        actionButtonLabel: tpl.defaultActionLabel,
                      });
                    }}
                    className="px-3 py-1.5 rounded-xl text-[11px] font-black bg-[#7045D8]/10 hover:bg-[#7045D8] text-[#7045D8] hover:text-white transition-all cursor-pointer flex items-center gap-1"
                  >
                    <Send className="w-3 h-3" /> Use Template
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
