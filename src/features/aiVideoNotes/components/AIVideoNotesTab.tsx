import * as React from 'react'
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  ClipboardPaste,
  Coins,
  Loader2,
  Play,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Video,
  X,
  Youtube,
} from 'lucide-react'
import type { ActiveTab } from '../../../types'
import { useBackHandler } from '../../../hooks/useBackHandler'
import { loadUserProfile } from '../../../utils/userProfileStorage'
import { isAdFreeEntitled } from '../../../services/payment/featureAccessService'
import { triggerRewardedAd } from '../../../utils/admobService'
import {
  addVideoNotesCoins,
  calculateVideoCoinCost,
  getVideoNotesCoinRules,
  getVideoNotesCoins,
  spendVideoNotesCoins,
} from '../lib/coins'
import { buildDemoNotes, deleteNote, findCachedNote, generateNotesViaGateway, listNotes, saveAttempt, saveNote } from '../lib/engine'
import { formatDuration, relativeDate, sleep, youtubeThumb } from '../lib/format'
import { parseYouTubeUrl } from '../lib/youtube'
import type { GenerateOptions, McqCountPref, NoteRecord, NotesLang, NotesStyle } from '../lib/types'
import { NotesPrintSheet, NotesView, printNotes } from './NotesView'
import { PracticeView, type PracticeResultData } from './PracticeView'

type View = 'home' | 'processing' | 'notes' | 'practice' | 'result' | 'print'

const PROCESSING_STEPS = [
  'वीडियो की जानकारी ली जा रही है…',
  'AI वीडियो देख रहा है…',
  'टॉपर स्टाइल नोट्स बनाए जा रहे हैं…',
  'अभ्यास प्रश्न (MCQ) तैयार हो रहे हैं…',
]

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div>
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <div className="mt-1.5 flex gap-1 rounded-xl bg-slate-100/90 dark:bg-ink-900 p-1">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={value === opt.value}
            className={`min-h-[38px] flex-1 rounded-lg px-2 text-xs font-semibold transition-ui ${
              value === opt.value
                ? 'bg-white dark:bg-ink-700 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function AIVideoNotesTab({
  onNavigateTab,
  onBack,
  personalGeminiKey,
}: {
  onNavigateTab?: (tab: ActiveTab) => void
  onBack?: () => void
  personalGeminiKey?: string
}) {
  const [view, setView] = React.useState<View>('home')
  const [records, setRecords] = React.useState<NoteRecord[]>([])
  const [active, setActive] = React.useState<NoteRecord | null>(null)
  const [link, setLink] = React.useState('')
  const [language, setLanguage] = React.useState<NotesLang>('hi')
  const [style, setStyle] = React.useState<NotesStyle>('detailed')
  const [mcqChoice, setMcqChoice] = React.useState<'10' | '20' | '30' | 'auto'>('10')
  const [error, setError] = React.useState<string | null>(null)
  const [notice, setNotice] = React.useState<string | null>(null)
  const [step, setStep] = React.useState(0)
  const [chunkProgress, setChunkProgress] = React.useState<string | null>(null)
  const [search, setSearch] = React.useState('')
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null)
  const [practiceIndices, setPracticeIndices] = React.useState<number[]>([])
  const [lastResult, setLastResult] = React.useState<PracticeResultData | null>(null)
  const abortRef = React.useRef<AbortController | null>(null)
  const userProfile = React.useMemo(() => loadUserProfile(), [])
  const userId = userProfile?.id || (userProfile as { uid?: string } | null)?.uid || 'guest'
  const isPro = isAdFreeEntitled(userProfile)
  const [coins, setCoins] = React.useState<number>(() => getVideoNotesCoins(userId))
  const [coinRules, setCoinRules] = React.useState(() => getVideoNotesCoinRules())
  const [isWatchingAd, setIsWatchingAd] = React.useState(false)

  React.useEffect(() => {
    setCoins(getVideoNotesCoins(userId))
    const syncRules = () => {
      setCoinRules(getVideoNotesCoinRules())
      setCoins(getVideoNotesCoins(userId))
    }
    window.addEventListener('disha_admob_config_changed', syncRules)
    return () => window.removeEventListener('disha_admob_config_changed', syncRules)
  }, [userId])

  const refresh = React.useCallback(async () => {
    setRecords(await listNotes())
  }, [])

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  const parsedLink = React.useMemo(() => parseYouTubeUrl(link), [link])

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return records
    return records.filter((r) => r.data.title.toLowerCase().includes(q) || (r.data.channel || '').toLowerCase().includes(q))
  }, [records, search])

  const goHomeTab = () => {
    if (view !== 'home') {
      setView('home')
      setError(null)
      return
    }
    if (onBack) onBack()
    else onNavigateTab?.('home')
  }

  useBackHandler(view !== 'home', () => {
    setView('home')
    setError(null)
  })

  const startProcessing = () => {
    setView('processing')
    setStep(0)
    setChunkProgress(null)
    setError(null)
    setNotice(null)
  }

  const runWithSteps = async (job: () => Promise<NoteRecord>) => {
    startProcessing()
    const timer = window.setInterval(() => {
      setStep((s) => (s < PROCESSING_STEPS.length - 1 ? s + 1 : s))
    }, 4500)
    try {
      const record = await job()
      await refresh()
      setActive(record)
      setView('notes')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'कुछ गलत हो गया। दोबारा कोशिश करो।'
      setError(msg)
      setView('home')
    } finally {
      window.clearInterval(timer)
    }
  }

  const handleGenerate = async () => {
    const parsed = parseYouTubeUrl(link)
    if (!parsed) {
      setError('सही YouTube लिंक डालो — जैसे https://www.youtube.com/watch?v=… या youtu.be/… वाला लिंक।')
      return
    }
    const mcqCount: McqCountPref = mcqChoice === 'auto' ? 'auto' : Number(mcqChoice)
    const options: GenerateOptions = { language, style, mcqCount }

    const cached = await findCachedNote(parsed.videoId, language, style, mcqCount)
    if (cached) {
      setActive(cached)
      setNotice('यह वीडियो पहले ही नोट्स में बना हुआ है — दोबारा समय नहीं लगा (0 कॉइन)।')
      setView('notes')
      return
    }

    if (!isPro && coins < 1) {
      setError('नोट्स बनाने के लिए कम से कम 1 कॉइन चाहिए। पूरा वीडियो Ad देखकर +5 मुफ्त कॉइन्स प्राप्त करें।')
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    await runWithSteps(async () => {
      const notes = await generateNotesViaGateway(
        {
          videoId: parsed.videoId,
          url: `https://www.youtube.com/watch?v=${parsed.videoId}`,
          options,
          signal: controller.signal,
          personalKey: personalGeminiKey,
        },
        (done, total) => {
          setChunkProgress(
            total > 1
              ? `AI वीडियो का हिस्सा ${done}/${total} पढ़ रहा है…`
              : total === 0
                ? `AI वीडियो का हिस्सा ${done} पढ़ रहा है…`
                : 'AI वीडियो पढ़ रहा है…'
          )
        }
      )
      const saved = await saveNote(notes)
      if (!isPro) {
        const cost = calculateVideoCoinCost(saved.data.durationSec)
        const { spent, remaining } = spendVideoNotesCoins(cost, userId)
        setCoins(remaining)
        setNotice(`नोट्स तैयार! ${spent} कॉइन उपयोग हुए • शेष बैलेंस: ${remaining} कॉइन्स`)
      }
      return saved
    })
  }

  const handleWatchAdForCoins = async () => {
    if (isWatchingAd) return
    setIsWatchingAd(true)
    try {
      const adStarted = await triggerRewardedAd(
        'video_notes_coins',
        (amount) => {
          const earned = amount || coinRules.coinsPerRewardedAd
          const next = addVideoNotesCoins(earned, userId)
          setCoins(next)
          setError(null)
          setNotice(`पूरा Ad देखने के लिए धन्यवाद! +${earned} कॉइन्स मिले • कुल बैलेंस: ${next} कॉइन्स`)
        },
        isPro,
        userId
      )
      if (!adStarted) {
        setNotice('अभी वीडियो Ad उपलब्ध नहीं है या एडमिन द्वारा बंद है।')
      }
    } catch {
      setNotice('वीडियो Ad लोड नहीं हो सका। थोड़ी देर बाद दोबारा कोशिश करें।')
    } finally {
      setIsWatchingAd(false)
    }
  }

  const handleDemo = async () => {
    await runWithSteps(async () => {
      await sleep(2600)
      return saveNote(buildDemoNotes(language))
    })
  }

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText()
      if (text.trim()) setLink(text.trim())
      else setNotice('क्लिपबोर्ड खाली है — पहले वीडियो का लिंक कॉपी करो।')
    } catch {
      setNotice('इस डिवाइस पर ऑटो-पेस्ट नहीं हो पा रहा — लिंक हाथ से डालो।')
    }
  }

  const handleDelete = async (id: string) => {
    await deleteNote(id)
    setConfirmDeleteId(null)
    await refresh()
    if (active?.id === id) {
      setActive(null)
      setView('home')
    }
  }

  const openPractice = (indices?: number[]) => {
    if (!active) return
    setPracticeIndices(indices && indices.length ? indices : active.data.mcqs.map((_, i) => i))
    setLastResult(null)
    setView('practice')
  }

  const handlePracticeComplete = async (result: PracticeResultData) => {
    if (!active) return
    const score = result.indices.length - result.wrongPositions.length
    await saveAttempt({
      notesId: active.id,
      score,
      total: result.indices.length,
      answers: result.answers,
      wrong: result.wrongPositions,
      durationSec: result.durationSec,
      questionIndices: result.indices,
      createdAt: new Date().toISOString(),
    })
    setLastResult(result)
    setView('result')
  }

  const langLabel = (lang: NotesLang) => (lang === 'hi' ? 'हिंदी' : lang === 'en' ? 'English' : 'Hinglish')

  const resultCorrect = lastResult ? lastResult.indices.length - lastResult.wrongPositions.length : 0
  const resultTotal = lastResult?.indices.length ?? 0
  const resultFrac = resultTotal > 0 ? resultCorrect / resultTotal : 0
  const RING_C = 2 * Math.PI * 52

  return (
    <div className="mx-auto w-full max-w-4xl px-3.5 sm:px-6 lg:px-8 pt-3 sm:pt-5 pb-8">
      {/* Minimal Header — home view only (sub-views carry their own headers) */}
      {view === 'home' && (
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={goHomeTab}
              aria-label="पीछे"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-slate-700 dark:text-slate-200 transition-ui hover:border-slate-300 active:scale-95"
            >
              <ArrowLeft className="h-4.5 w-4.5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <Youtube className="h-4.5 w-4.5" />
              </span>
              <h1 className="truncate font-hindi text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Video Notes AI
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!isPro && (
              <button
                type="button"
                onClick={() => void handleWatchAdForCoins()}
                disabled={isWatchingAd}
                title={`पूरा वीडियो Ad देखें और +${coinRules.coinsPerRewardedAd} कॉइन्स पाएँ`}
                className="flex h-9 items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 text-xs font-bold text-amber-800 dark:text-amber-300 transition-ui hover:bg-amber-500/15 active:scale-95 disabled:opacity-60"
              >
                <Coins className="h-3.5 w-3.5 text-amber-500" />
                <span className="tabular-nums">{coins}</span>
                <span className="text-[12px] font-semibold text-amber-700 dark:text-amber-200">+{coinRules.coinsPerRewardedAd}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleDemo()}
              className="h-9 shrink-0 rounded-full border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 px-3.5 text-xs font-semibold text-slate-600 dark:text-slate-300 transition-ui hover:border-disha-purple/40 hover:text-disha-purple dark:hover:text-disha-purple-light active:scale-95"
            >
              डेमो
            </button>
          </div>
        </header>
      )}

      {notice && view !== 'processing' && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
          <Check className="h-4 w-4 shrink-0" />
          <span className="flex-1">{notice}</span>
          <button type="button" aria-label="बंद करो" onClick={() => setNotice(null)} className="shrink-0 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {view === 'home' && (
        <div className="mt-4 space-y-6">
          <section className="rounded-[24px] border border-slate-200/90 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-6 shadow-card space-y-4">
            {/* Unified YouTube Link Bar */}
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-ink-600 bg-slate-50/80 dark:bg-ink-900/90 p-1.5 pl-3.5 transition-ui focus-within:border-disha-purple focus-within:bg-white dark:focus-within:bg-ink-900 focus-within:ring-2 focus-within:ring-disha-purple/15">
              <Youtube
                className={`h-5 w-5 shrink-0 transition-ui ${
                  parsedLink ? 'text-rose-500' : 'text-slate-400'
                }`}
              />
              <input
                id="ai-videonotes-link"
                type="url"
                inputMode="url"
                aria-label="YouTube video link"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value)
                  if (error) setError(null)
                }}
                placeholder="YouTube लिंक यहाँ पेस्ट करें…"
                className="min-h-[44px] min-w-0 flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
              />
              {link.trim() ? (
                <button
                  type="button"
                  onClick={() => {
                    setLink('')
                    setError(null)
                  }}
                  aria-label="साफ़ करें"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-ui hover:bg-slate-200/60 dark:hover:bg-ink-700 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handlePaste()}
                  className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-ink-600 bg-white dark:bg-ink-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-2xs transition-ui hover:border-slate-300 active:scale-95"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" /> पेस्ट
                </button>
              )}
            </div>

            {/* Instant Video Preview when valid link is detected */}
            {parsedLink && (
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 dark:border-ink-600 bg-slate-50/70 dark:bg-ink-900/60 p-2">
                <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-200 dark:bg-ink-700">
                  <img
                    src={youtubeThumb(parsedLink.videoId, 'mq')}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/20 text-white">
                    <Play className="h-3.5 w-3.5 fill-current" />
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                    YouTube वीडियो तैयार
                  </p>
                  <p className="mt-0.5 truncate tabular-nums text-[12px] text-slate-400">
                    {parsedLink.videoId}
                  </p>
                </div>
                <span aria-hidden className="mr-2 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
              </div>
            )}

            {/* Compact Options Grid */}
            <div className="space-y-3 pt-0.5">
              <Segmented
                label="भाषा"
                value={language}
                options={[
                  { value: 'hi', label: 'हिंदी' },
                  { value: 'en', label: 'English' },
                  { value: 'hinglish', label: 'Hinglish' },
                ]}
                onChange={(v) => setLanguage(v)}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Segmented
                  label="स्टाइल"
                  value={style}
                  options={[
                    { value: 'detailed', label: 'विस्तृत' },
                    { value: 'short', label: 'संक्षिप्त' },
                  ]}
                  onChange={(v) => setStyle(v)}
                />
                <Segmented
                  label="MCQ"
                  value={mcqChoice}
                  options={[
                    { value: '10', label: '10' },
                    { value: '20', label: '20' },
                    { value: '30', label: '30' },
                    { value: 'auto', label: 'ऑटो' },
                  ]}
                  onChange={(v) => setMcqChoice(v)}
                />
              </div>
            </div>

            {error && (
              <div className="rounded-2xl bg-rose-500/10 border border-rose-500/25 p-3">
                <p className="text-xs leading-relaxed text-rose-700 dark:text-rose-200">{error}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {!isPro && (
                    <button
                      type="button"
                      onClick={() => void handleWatchAdForCoins()}
                      disabled={isWatchingAd}
                      className="min-h-[36px] flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-3 text-xs font-semibold text-white transition-ui disabled:opacity-60"
                    >
                      <Video className="h-3.5 w-3.5" /> पूरा Ad देखें (+{coinRules.coinsPerRewardedAd} कॉइन्स)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDemo()}
                    className="min-h-[36px] rounded-xl bg-disha-purple hover:bg-disha-purple-deep px-3 text-xs font-semibold text-white transition-ui"
                  >
                    डेमो देखें
                  </button>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    className="min-h-[36px] rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-ui"
                  >
                    बंद करें
                  </button>
                </div>
              </div>
            )}

            {!isPro && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/8 px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                  <Coins className="h-4 w-4 shrink-0 text-amber-500" />
                  <span>
                    <strong className="tabular-nums">{coins} कॉइन्स</strong> · {coinRules.minutesPerCoin} मिनट वीडियो = 1 कॉइन
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleWatchAdForCoins()}
                  disabled={isWatchingAd}
                  className="flex min-h-[34px] items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-3 text-xs font-bold text-white shadow-2xs transition-ui active:scale-95 disabled:opacity-60"
                >
                  <Video className="h-3.5 w-3.5" />
                  {isWatchingAd ? 'Ad लोड हो रहा है…' : `पूरा Ad देखें (+${coinRules.coinsPerRewardedAd} कॉइन्स)`}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleGenerate()}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep font-hindi text-[15px] font-bold text-white shadow-xs transition-ui active:scale-[0.99]"
            >
              <Sparkles className="h-4.5 w-4.5" /> नोट्स बनाएँ
            </button>

            {personalGeminiKey && (
              <p className="flex items-center justify-center gap-1.5 text-[12px] font-medium text-emerald-600 dark:text-emerald-400">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Personal Gemini Key सक्रिय
              </p>
            )}
          </section>

          {/* Library (device only) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                मेरे नोट्स <span className="ml-1 text-xs font-medium text-slate-400">{records.length}</span>
              </h2>
            </div>

            {records.length > 0 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="नोट्स खोजें…"
                  aria-label="नोट्स खोजें"
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 pl-10 pr-3 text-sm text-slate-900 dark:text-white outline-none focus:border-disha-purple focus:ring-2 focus:ring-disha-purple/15"
                />
              </div>
            )}

            {filtered.length === 0 ? (
              <div className="rounded-[20px] border border-dashed border-slate-200 dark:border-ink-600 bg-white/50 dark:bg-ink-800/40 py-8 px-4 text-center">
                <BookOpen className="mx-auto h-6 w-6 text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {records.length === 0 ? 'अभी कोई नोट्स नहीं हैं' : 'कोई नोट्स नहीं मिला'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filtered.map((record) => {
                  const validThumb = /^[A-Za-z0-9_-]{11}$/.test(record.videoId)
                  const confirming = confirmDeleteId === record.id
                  return (
                    <article
                      key={record.id}
                      className="flex items-center gap-3.5 rounded-[20px] border border-slate-200/90 dark:border-ink-600 bg-white dark:bg-ink-800 p-3 shadow-card transition-ui"
                    >
                      <div className="relative h-[70px] w-[112px] shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-ink-700">
                        {validThumb ? (
                          <img
                            src={youtubeThumb(record.videoId, 'mq')}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-disha-purple to-disha-purple-deep text-white">
                            <Play className="h-5 w-5" />
                          </div>
                        )}
                        <span className="absolute inset-0 flex items-center justify-center">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white">
                            <Play className="ml-0.5 h-3.5 w-3.5" />
                          </span>
                        </span>
                        {typeof record.data.durationSec === 'number' && record.data.durationSec > 0 && (
                          <span className="absolute bottom-1 right-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[12px] font-semibold text-white">
                            {formatDuration(record.data.durationSec, 'hi')}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="line-clamp-2 font-hindi text-sm font-semibold leading-snug text-slate-900 dark:text-white">
                          {record.data.title}
                        </h3>
                        <p className="mt-1 truncate text-[12px] text-slate-500 dark:text-slate-400">
                          {langLabel(record.data.language)} · {record.data.sections.length} अध्याय · {record.data.mcqs.length} MCQ · {relativeDate(record.createdAt, 'hi')}
                        </p>
                        {confirming ? (
                          <div className="mt-2 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDelete(record.id)}
                              className="min-h-[32px] rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white"
                            >
                              मिटाएँ
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[32px] rounded-lg bg-slate-100 dark:bg-ink-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                              रद्द
                            </button>
                          </div>
                        ) : (
                          <div className="mt-2 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setActive(record)
                                setNotice(null)
                                setView('notes')
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-disha-purple hover:bg-disha-purple-deep px-3.5 text-xs font-semibold text-white transition-ui active:scale-95"
                            >
                              खोलो <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(record.id)}
                              aria-label={`नोट्स मिटाओ: ${record.data.title}`}
                              className="flex h-[34px] w-[34px] items-center justify-center rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-500 dark:text-slate-300 transition-ui hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {view === 'processing' && (
        <div className="mt-6 space-y-4">
          <section className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-6 text-center shadow-card">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[20px] bg-disha-purple">
              <Loader2 className="h-8 w-8 animate-spin text-white" />
            </span>
            <p className="mt-4 font-hindi text-base font-bold text-slate-900 dark:text-white">{chunkProgress || PROCESSING_STEPS[step]}</p>
            <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              ऐप खुला रखो — AI वीडियो देखकर नोट्स बना रहा है। लंबे वीडियो में 2–5 मिनट लग सकते हैं।
            </p>
            <div className="mx-auto mt-6 max-w-sm space-y-0 text-left">
              {PROCESSING_STEPS.map((label, i) => (
                <div key={label} className="relative flex gap-3 pb-4 last:pb-0">
                  {i < PROCESSING_STEPS.length - 1 && (
                    <span aria-hidden className={`absolute left-[13px] top-7 h-[calc(100%-24px)] w-0.5 rounded-full ${i < step ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-ink-600'}`} />
                  )}
                  <span className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    i < step
                      ? 'bg-emerald-500 text-white'
                      : i === step
                        ? 'bg-disha-purple text-white'
                        : 'border border-slate-300 dark:border-ink-600 text-slate-500 dark:text-slate-400'
                  }`}>
                    {i < step ? <Check className="h-3.5 w-3.5" /> : i === step ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                  </span>
                  <p className={`pt-0.5 text-sm ${i < step ? 'text-emerald-600 dark:text-emerald-400' : i === step ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                    {label}
                  </p>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort()
                setView('home')
                setError('नोट्स बनाना रोक दिया गया।')
              }}
              className="mt-5 min-h-[44px] rounded-xl bg-slate-100 dark:bg-ink-700 px-5 text-sm font-bold text-slate-700 dark:text-slate-200"
            >
              रद्द करो
            </button>
          </section>
        </div>
      )}

      {view === 'notes' && active && (
        <div className="mt-4">
          <NotesView
            record={active}
            onBack={() => setView('home')}
            onPractice={() => openPractice()}
            onPrint={() => setView('print')}
          />
        </div>
      )}

      {view === 'practice' && active && (
        <div className="mt-4">
          <PracticeView
            record={active}
            indices={practiceIndices}
            onExit={() => setView('notes')}
            onComplete={(result) => void handlePracticeComplete(result)}
          />
        </div>
      )}

      {view === 'result' && active && lastResult && (
        <div className="mt-4 space-y-3.5">
          <section className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-6 text-center shadow-card">
            <div className="relative mx-auto h-[132px] w-[132px]">
              <svg width="132" height="132" viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
                <defs>
                  <linearGradient id="aiNotesScoreGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#7045D8" />
                    <stop offset="100%" stopColor="#5B32BF" />
                  </linearGradient>
                </defs>
                <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-slate-200 dark:stroke-ink-600" />
                <circle
                  cx="60" cy="60" r="52" fill="none" strokeWidth="10" strokeLinecap="round"
                  stroke="url(#aiNotesScoreGrad)"
                  strokeDasharray={RING_C}
                  strokeDashoffset={RING_C * (1 - resultFrac)}
                />
              </svg>
              <div className="flex h-full flex-col items-center justify-center">
                <Trophy className="h-5 w-5 text-amber-500" />
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {resultCorrect}<span className="text-base text-slate-400">/{resultTotal}</span>
                </p>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">सही उत्तर</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {resultCorrect} सही
              </span>
              <span className="rounded-full bg-rose-500/10 px-2.5 py-1 text-xs font-bold text-rose-600 dark:text-rose-400">
                {lastResult.wrongPositions.length} गलत
              </span>
              <span className="rounded-full bg-slate-100 dark:bg-ink-700 px-2.5 py-1 text-xs font-bold text-slate-500 dark:text-slate-300">
                समय: {formatDuration(lastResult.durationSec, 'hi')}
              </span>
            </div>
            {lastResult.wrongPositions.length === 0 && (
              <p className="mt-2.5 font-hindi text-sm font-bold text-emerald-600 dark:text-emerald-400">वाह, सब सही!</p>
            )}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {lastResult.wrongPositions.length > 0 && (
                <button
                  type="button"
                  onClick={() => openPractice(lastResult.wrongPositions.map((p) => lastResult.indices[p]))}
                  className="min-h-[46px] rounded-xl bg-disha-purple px-4 text-sm font-bold text-white"
                >
                  गलत प्रश्न फिर से ({lastResult.wrongPositions.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setView('notes')}
                className="min-h-[46px] rounded-xl bg-slate-100 dark:bg-ink-700 px-4 text-sm font-bold text-slate-700 dark:text-slate-200"
              >
                नोट्स पर वापस
              </button>
            </div>
          </section>

          {lastResult.wrongPositions.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="px-0.5 text-sm font-bold text-slate-900 dark:text-white">गलत हुए प्रश्न</h3>
              {lastResult.wrongPositions.map((pos) => {
                const mcq = active.data.mcqs[lastResult.indices[pos]]
                const picked = lastResult.answers[pos]
                if (!mcq) return null
                return (
                  <article key={pos} className="rounded-[18px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4">
                    <p className="text-base font-semibold leading-relaxed text-slate-900 dark:text-white">{mcq.question}</p>
                    {picked !== null && picked !== undefined && (
                      <p className="mt-1.5 text-sm text-rose-600 dark:text-rose-400">आपका उत्तर: {mcq.options[picked]}</p>
                    )}
                    <p className="text-sm text-emerald-600 dark:text-emerald-400">सही उत्तर: {mcq.options[mcq.correctIndex]}</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{mcq.explanation}</p>
                  </article>
                )
              })}
            </section>
          )}
        </div>
      )}

      {view === 'print' && active && (
        <div className="mt-4 space-y-3.5">
          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => setView('notes')}
              aria-label="वापस नोट्स पर"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 transition-ui"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => void printNotes(active)}
              className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep text-sm font-bold text-white transition-ui active:scale-[0.99]"
            >
              <Printer className="h-4.5 w-4.5" /> PDF बनाओ / प्रिंट करो
            </button>
          </div>
          <p className="text-center text-xs text-slate-500 dark:text-slate-400 print:hidden">
            प्रिंट डायलॉग में "Save as PDF" चुनो — A4 हैंडआउट तैयार हो जाएगा।
          </p>
          <NotesPrintSheet record={active} />
        </div>
      )}
    </div>
  )
}
