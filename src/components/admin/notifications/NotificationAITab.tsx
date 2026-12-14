import React, { useState, useEffect } from 'react';
import {
  Brain,
  Sparkles,
  AlertTriangle,
  Clock,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import {
  NotificationAIRecommendation,
  NotificationCampaign,
} from '../../../types/smartNotifications';
import {
  fetchCampaigns,
  generateSmartNotificationRecommendations,
} from '../../../services/notifications/smartNotificationService';
import { triggerHaptic } from '../../../utils/audioFeedback';

interface NotificationAITabProps {
  canApprove?: boolean;
  onDraftSuggestedCampaign: (draft: Partial<NotificationCampaign>) => void;
}

export const NotificationAITab: React.FC<NotificationAITabProps> = ({
  canApprove = true,
  onDraftSuggestedCampaign,
}) => {
  const [recs, setRecs] = useState<NotificationAIRecommendation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCampaigns().then((camps) => {
      setRecs(generateSmartNotificationRecommendations(camps));
      setLoading(false);
    });
  }, []);

  return (
    <div className="space-y-6">
      {/* HUMAN-IN-THE-LOOP GUARANTEE BANNER */}
      <div className="p-4 rounded-3xl bg-purple-500/10 border border-purple-500/20 text-purple-900 dark:text-purple-200 flex items-start gap-3">
        <div className="p-2.5 rounded-[20px] bg-disha-purple text-white shrink-0">
          <Brain className="w-5 h-5" />
        </div>
        <div>
          <h4 className="text-sm font-black flex items-center gap-2">
            AI नोटिफिकेशन इंटेलिजेंस एडवाइजर (Human-in-the-Loop Safe Mode)
            <span className="px-2 py-0.5 text-[9px] font-black rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
              Admin Approval Mandatory
            </span>
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
            AI ऐतिहासिक जुड़ाव का विश्लेषण कर उपयुक्त समय, दोहराव चेतावनी और सामग्री सुधार सुझाता है। एडमिन की स्वीकृति के बिना कोई अभियान स्वतः नहीं भेजा जाएगा।
          </p>
        </div>
      </div>

      {/* RECOMMENDATIONS CARDS */}
      {loading ? (
        <div className="p-6 text-center text-xs text-slate-500">AI विश्लेषण हो रहा है...</div>
      ) : (
        <div className="space-y-3">
          {recs.map((rec) => (
            <div
              key={rec.id}
              className={`p-5 rounded-3xl border space-y-3 ${
                rec.severity === 'warning'
                  ? 'bg-amber-500/5 border-amber-500/30'
                  : rec.severity === 'opportunity'
                  ? 'bg-emerald-500/5 border-emerald-500/30'
                  : 'bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 mt-0.5">
                    {rec.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                    ) : rec.type === 'timing' ? (
                      <Clock className="w-4 h-4 text-disha-purple" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-disha-purple" />
                    )}
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">{rec.title}</h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{rec.description}</p>
                  </div>
                </div>

                {rec.suggestedAction && canApprove && (
                  <button
                    onClick={() => {
                      triggerHaptic('medium');
                      onDraftSuggestedCampaign({
                        name: rec.suggestedAction!.campaignName,
                        hindiTitle: rec.suggestedAction!.hindiTitle,
                        hindiMessage: rec.suggestedAction!.hindiMessage,
                        deepLinkScreen: rec.suggestedAction!.deepLinkScreen || 'revision',
                        targetSegment: {
                          segmentType: rec.suggestedAction!.segmentType || 'inactive_users',
                        },
                      });
                    }}
                    className="px-3.5 py-2 rounded-xl text-xs font-black bg-disha-purple hover:bg-disha-purple text-white flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-auto"
                  >
                    <span>Draft into Campaign</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
