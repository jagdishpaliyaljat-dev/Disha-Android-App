import React, { useState } from 'react';
import {
  Play,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Smartphone,
  Eye,
  EyeOff,
  UserCheck,
  Crown,
  FileDown,
  Layers,
  Terminal,
} from 'lucide-react';
import {
  showBannerAd,
  hideBannerAd,
  triggerInterstitialAd,
  triggerRewardedAd,
  showAppOpenAd,
  triggerPdfDownloadRewardedAd,
  requestUmpConsent,
} from '../../../utils/admobService';
import { triggerHaptic } from '../../../utils/audioFeedback';
import { Capacitor } from '@capacitor/core';

export const AdMobTestConsoleTab: React.FC = () => {
  const [isSimulatedPro, setIsSimulatedPro] = useState(false);
  const [bannerActive, setBannerActive] = useState(false);
  const [testingFormat, setTestingFormat] = useState<string | null>(null);
  const [logs, setLogs] = useState<Array<{ time: string; msg: string; type: 'info' | 'success' | 'warn' | 'error' }>>([
    {
      time: new Date().toLocaleTimeString(),
      msg: 'AdMob Test Console Ready. Native SDK or Web Preview Active.',
      type: 'info',
    },
  ]);

  const isNative = Capacitor.isNativePlatform();

  const addLog = (msg: string, type: 'info' | 'success' | 'warn' | 'error' = 'info') => {
    setLogs((prev) => [
      { time: new Date().toLocaleTimeString(), msg, type },
      ...prev.slice(0, 30),
    ]);
  };

  const handleTestBanner = async () => {
    triggerHaptic('light');
    if (bannerActive) {
      await hideBannerAd();
      setBannerActive(false);
      addLog('Banner ad hidden successfully.', 'info');
    } else {
      setTestingFormat('banner');
      addLog(`Requesting Banner Ad (Pro: ${isSimulatedPro ? 'YES' : 'NO'})...`);
      const ok = await showBannerAd('home', isSimulatedPro);
      setTestingFormat(null);
      if (ok) {
        setBannerActive(true);
        addLog(
          isNative
            ? 'Native Adaptive Banner Ad displayed at bottom of screen!'
            : 'Web Preview simulated banner ad active.',
          'success'
        );
      } else {
        addLog(
          isSimulatedPro
            ? 'Banner ad blocked: User is in VIP Mode (Ad-Free).'
            : 'Banner ad did not show (check enabled status or limits).',
          'warn'
        );
      }
    }
  };

  const handleTestInterstitial = async () => {
    triggerHaptic('light');
    setTestingFormat('interstitial');
    addLog(`Requesting Interstitial Ad on test_result (Pro: ${isSimulatedPro ? 'YES' : 'NO'})...`);
    const ok = await triggerInterstitialAd('test_result', isSimulatedPro, 'manual_test');
    setTestingFormat(null);
    if (ok) {
      addLog(
        isNative
          ? 'Native full-screen Interstitial Ad presented!'
          : 'Web Preview simulated interstitial ad completed.',
        'success'
      );
    } else {
      addLog(
        isSimulatedPro
          ? 'Interstitial ad blocked: User is in VIP Mode (Ad-Free).'
          : 'Interstitial ad blocked by cooldown, session limit, or disabled status.',
        'warn'
      );
    }
  };

  const handleTestRewarded = async () => {
    triggerHaptic('light');
    setTestingFormat('rewarded');
    addLog(`Requesting Rewarded Video Ad (Pro: ${isSimulatedPro ? 'YES' : 'NO'})...`);
    const ok = await triggerRewardedAd(
      'ai_doubts',
      (amount) => {
        addLog(`Reward successfully unlocked! Awarded ${amount} AI Doubt credits.`, 'success');
      },
      isSimulatedPro
    );
    setTestingFormat(null);
    if (!ok) {
      addLog('Rewarded ad skipped or failed to trigger.', 'warn');
    }
  };

  const handleTestAppOpen = async () => {
    triggerHaptic('light');
    setTestingFormat('appOpen');
    addLog(`Requesting App Open Ad (Pro: ${isSimulatedPro ? 'YES' : 'NO'})...`);
    const ok = await showAppOpenAd(isSimulatedPro);
    setTestingFormat(null);
    if (ok) {
      addLog('App Open ad presented successfully!', 'success');
    } else {
      addLog('App Open ad skipped (cooldown active, VIP user, or disabled).', 'info');
    }
  };

  const handleTestPdfRewarded = async () => {
    triggerHaptic('light');
    setTestingFormat('pdfRewarded');
    addLog(`Requesting PDF Rewarded Video Ad (Pro: ${isSimulatedPro ? 'YES' : 'NO'})...`);
    const ok = await triggerPdfDownloadRewardedAd(
      () => {
        addLog('PDF Download unlocked & granted to student.', 'success');
      },
      isSimulatedPro
    );
    setTestingFormat(null);
    if (ok) {
      addLog('PDF download rewarded workflow executed.', 'info');
    }
  };

  const handleTestUmp = async () => {
    triggerHaptic('light');
    addLog('Requesting Google UMP Consent flow...');
    const res = await requestUmpConsent();
    addLog(`UMP Consent Status: ${res.status} (Obtained: ${res.consentObtained})`, 'success');
  };

  return (
    <div className="space-y-6">
      {/* 1. SIMULATED USER ROLE TOGGLE */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#7045D8]" />
              छात्र प्रोफाइल सिमुलेशन (Simulate Student Role)
            </h4>
            <p className="text-xs text-slate-500">
              यह जांचने के लिए कि विज्ञापन केवल फ्री छात्रों को दिखते हैं और VIP छात्रों को ब्लॉक रहते हैं
            </p>
          </div>

          <div className="flex rounded-[20px] p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => {
                triggerHaptic('light');
                setIsSimulatedPro(false);
                addLog('Simulated Role switched to: Free Student (Ads Enabled)');
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                !isSimulatedPro
                  ? 'bg-white dark:bg-[#251D4A] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              मुफ़्त छात्र (Free Student)
            </button>
            <button
              onClick={() => {
                triggerHaptic('light');
                setIsSimulatedPro(true);
                addLog('Simulated Role switched to: VIP Student (100% Ad-Free)');
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1 ${
                isSimulatedPro
                  ? 'bg-[#7045D8] text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              VIP छात्र (Ad-Free)
            </button>
          </div>
        </div>
      </div>

      {/* 2. INTERACTIVE TEST BUTTONS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {/* Banner Test */}
        <button
          onClick={handleTestBanner}
          disabled={Boolean(testingFormat)}
          className={`p-4 rounded-3xl border transition-all text-left flex flex-col justify-between cursor-pointer ${
            bannerActive
              ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
              : 'bg-white dark:bg-[#1B1536] border-slate-200 dark:border-[#31275E] hover:border-purple-400'
          }`}
        >
          <div className="flex items-center justify-between w-full mb-3">
            <span className="text-[10px] font-black uppercase tracking-wider opacity-80">Banner Ad</span>
            <Play className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-black">{bannerActive ? 'बैनर छुपाएं' : 'बैनर दिखाएं'}</p>
            <p className="text-[10px] opacity-75">{bannerActive ? 'Hide Banner' : 'Show Banner'}</p>
          </div>
        </button>

        {/* Interstitial Test */}
        <button
          onClick={handleTestInterstitial}
          disabled={Boolean(testingFormat)}
          className="p-4 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-blue-400 transition-all text-left flex flex-col justify-between cursor-pointer"
        >
          <div className="flex items-center justify-between w-full mb-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Interstitial</span>
            <Play className="w-4 h-4 text-blue-500" />
          </div>
          <div>
            <p className="text-xs font-black text-slate-900 dark:text-white">इंटरस्टीशियल Ad</p>
            <p className="text-[10px] text-slate-500">क्विज़ रिजल्ट सिमुलेशन</p>
          </div>
        </button>

        {/* Rewarded Test */}
        <button
          onClick={handleTestRewarded}
          disabled={Boolean(testingFormat)}
          className="p-4 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-amber-400 transition-all text-left flex flex-col justify-between cursor-pointer"
        >
          <div className="flex items-center justify-between w-full mb-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Rewarded</span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </div>
          <div>
            <p className="text-xs font-black text-slate-900 dark:text-white">रिवार्डेड वीडियो</p>
            <p className="text-[10px] text-slate-500">AI डाउट्स अनलॉक</p>
          </div>
        </button>

        {/* App Open Test */}
        <button
          onClick={handleTestAppOpen}
          disabled={Boolean(testingFormat)}
          className="p-4 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-indigo-400 transition-all text-left flex flex-col justify-between cursor-pointer"
        >
          <div className="flex items-center justify-between w-full mb-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">App Open</span>
            <Smartphone className="w-4 h-4 text-indigo-500" />
          </div>
          <div>
            <p className="text-xs font-black text-slate-900 dark:text-white">ऐप ओपन Ad</p>
            <p className="text-[10px] text-slate-500">कोल्ड स्टार्ट सिमुलेशन</p>
          </div>
        </button>

        {/* PDF Rewarded Test */}
        <button
          onClick={handleTestPdfRewarded}
          disabled={Boolean(testingFormat)}
          className="p-4 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-emerald-400 transition-all text-left flex flex-col justify-between cursor-pointer"
        >
          <div className="flex items-center justify-between w-full mb-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">PDF Rewarded</span>
            <FileDown className="w-4 h-4 text-emerald-500" />
          </div>
          <div>
            <p className="text-xs font-black text-slate-900 dark:text-white">PDF रिवार्ड अनलॉक</p>
            <p className="text-[10px] text-slate-500">डाउनलोड एक्सेस टेस्ट</p>
          </div>
        </button>

        {/* UMP Consent Test */}
        <button
          onClick={handleTestUmp}
          disabled={Boolean(testingFormat)}
          className="p-4 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-purple-400 transition-all text-left flex flex-col justify-between cursor-pointer"
        >
          <div className="flex items-center justify-between w-full mb-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Privacy UMP</span>
            <CheckCircle2 className="w-4 h-4 text-purple-500" />
          </div>
          <div>
            <p className="text-xs font-black text-slate-900 dark:text-white">UMP सहमति संवाद</p>
            <p className="text-[10px] text-slate-500">Consent Flow Test</p>
          </div>
        </button>
      </div>

      {/* 3. REALTIME LOG TERMINAL */}
      <div className="p-5 rounded-3xl bg-slate-900 text-slate-100 font-mono text-xs space-y-2.5 shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2 text-slate-400">
            <Terminal className="w-4 h-4" />
            <span className="text-[11px] font-bold">AdMob Live Diagnostics Stream</span>
          </div>
          <button
            onClick={() => setLogs([])}
            className="text-[10px] text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
          >
            Clear Log
          </button>
        </div>

        <div className="max-h-56 overflow-y-auto space-y-1 text-[11px] pr-2">
          {logs.map((l, i) => (
            <div key={i} className="flex items-start gap-2 leading-relaxed">
              <span className="text-slate-500 shrink-0">[{l.time}]</span>
              <span
                className={
                  l.type === 'success'
                    ? 'text-emerald-400'
                    : l.type === 'warn'
                    ? 'text-amber-400'
                    : l.type === 'error'
                    ? 'text-rose-400'
                    : 'text-slate-300'
                }
              >
                {l.msg}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
