import * as React from 'react'
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  ClipboardPaste,
  FileDown,
  Link2,
  Loader2,
  Play,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  X,
  Youtube,
} from 'lucide-react'
import type { ActiveTab } from '../../../types'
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
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">{label}</p>
      <div className="mt-2 flex gap-1 rounded-full bg-slate-100 dark:bg-ink-900 p-1">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={value === opt.value}
            className={`min-h-[38px] flex-1 rounded-full px-1 text-xs font-bold transition-ui ${
              value === opt.value
                ? 'bg-gradient-to-r from-disha-purple to-disha-purple-deep text-white shadow-[0_6px_16px_-6px_rgba(112,69,216,0.7)]'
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

  const refresh = React.useCallback(async () => {
    setRecords(await listNotes())
  }, [])

  React.useEffect(() => {
    void refresh()
  }, [refresh])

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
      setNotice('यह वीडियो पहले ही नोट्स में बना हुआ है — दोबारा समय नहीं लगा।')
      setView('notes')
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
      return saveNote(notes)
    })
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
    <div className="mx-auto w-full max-w-6xl px-3 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-32 md:pb-10">
      {/* Premium hero — home view only (sub-views carry their own headers) */}
      {view === 'home' && (
        <section className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-disha-purple via-disha-purple-deep to-[#341873] p-5 text-white shadow-[0_18px_40px_-14px_rgba(112,69,216,0.65)]">
          <div aria-hidden className="absolute -right-10 -top-16 h-44 w-44 rounded-full bg-white/10" />
          <div aria-hidden className="absolute -bottom-24 right-20 h-44 w-44 rounded-full bg-white/5" />
          <div className="relative flex items-start gap-3">
            <button
              type="button"
              onClick={goHomeTab}
              aria-label="पीछे"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 border border-white/25 text-white transition-ui active:scale-95"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="flex flex-wrap items-center gap-2 font-hindi text-xl font-black leading-tight">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/15">
                  <Youtube className="h-5 w-5" />
                </span>
                Video Notes AI
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-black tracking-wide text-disha-purple-deep">
                  FREE
                </span>
              </h1>
              <p className="mt-1.5 font-hindi text-[13px] leading-relaxed text-white/85">
                किसी भी YouTube लेक्चर का लिंक डालो — टॉपर नोट्स, MCQ अभ्यास और PDF हैंडआउट तैयार।
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {['हिंदी · English · Hinglish', 'समय के साथ नोट्स', 'MCQ अभ्यास', 'A4 PDF'].map((chip) => (
                  <span key={chip} className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/90">
                    {chip}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {notice && view !== 'processing' && (
        <div className="mt-3 flex items-start gap-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-sm text-emerald-800 dark:text-emerald-200">
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{notice}</span>
          <button type="button" aria-label="बंद करो" onClick={() => setNotice(null)} className="shrink-0">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {view === 'home' && (
        <div className="mt-4 space-y-4">
          <section className="rounded-[24px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-5 shadow-card space-y-4">
            <label htmlFor="ai-videonotes-link" className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
              YouTube video link
            </label>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="ai-videonotes-link"
                  type="url"
                  inputMode="url"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://youtu.be/…"
                  className="min-h-[52px] w-full rounded-2xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 pl-9 pr-3 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-disha-purple"
                />
              </div>
              <button
                type="button"
                onClick={() => void handlePaste()}
                className="flex min-h-[52px] shrink-0 items-center gap-1.5 rounded-2xl bg-slate-100 dark:bg-ink-700 px-3 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <ClipboardPaste className="h-4 w-4" /> पेस्ट
              </button>
            </div>

            <Segmented
              label="नोट्स की भाषा"
              value={language}
              options={[
                { value: 'hi', label: 'हिंदी' },
                { value: 'en', label: 'English' },
                { value: 'hinglish', label: 'Hinglish' },
              ]}
              onChange={(v) => setLanguage(v)}
            />
            <Segmented
              label="स्टाइल"
              value={style}
              options={[
                { value: 'detailed', label: 'विस्तृत नोट्स' },
                { value: 'short', label: 'छोटा रिवीजन' },
              ]}
              onChange={(v) => setStyle(v)}
            />
            <Segmented
              label="MCQ कितने हों?"
              value={mcqChoice}
              options={[
                { value: '10', label: '10' },
                { value: '20', label: '20' },
                { value: '30', label: '30' },
                { value: 'auto', label: 'ऑटो' },
              ]}
              onChange={(v) => setMcqChoice(v)}
            />

            {error && (
              <div className="rounded-2xl bg-rose-500/10 border border-rose-500/25 p-3.5">
                <p className="text-sm leading-relaxed text-rose-700 dark:text-rose-200">{error}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDemo()}
                    className="min-h-[40px] rounded-xl bg-disha-purple px-3.5 text-xs font-bold text-white"
                  >
                    डेमो नोट्स देखकर आज़माओ
                  </button>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    className="min-h-[40px] rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 px-3.5 text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    बंद करो
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleGenerate()}
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-disha-purple to-disha-purple-deep font-hindi text-base font-bold text-white shadow-[0_12px_28px_-10px_rgba(112,69,216,0.7)] transition-ui active:scale-[0.99]"
            >
              <Sparkles className="h-5 w-5" /> नोट्स बनाओ
            </button>
            <p className="text-center text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
              नोट्स आपके ही फोन में सहेजे जाएंगे · हर छात्र के लिए मुफ़्त · लंबे वीडियो में कुछ मिनट लग सकते हैं
            </p>
            {personalGeminiKey && (
              <p className="text-center text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                आपकी अपनी Gemini key लगी है — लंबे वीडियो भी इसी से बनेंगे
              </p>
            )}
          </section>

          <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-ink-600 rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 shadow-card overflow-hidden">
            {[
              { icon: Link2, title: 'लिंक डालो', desc: 'कोई भी लेक्चर' },
              { icon: BookOpen, title: 'नोट्स + MCQ', desc: 'समय के साथ' },
              { icon: FileDown, title: 'PDF निकालो', desc: 'A4 हैंडआउट' },
            ].map((s, i) => (
              <div key={s.title} className="p-3.5 text-center">
                <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light">
                  <s.icon className="h-4.5 w-4.5" />
                </span>
                <p className="mt-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <span className="text-disha-purple dark:text-disha-purple-light">{i + 1}.</span> {s.title}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{s.desc}</p>
              </div>
            ))}
          </div>

          {/* Library (device only) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                मेरे नोट्स <span className="text-slate-400 text-sm font-semibold">({records.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => void handleDemo()}
                className="text-xs font-bold text-disha-purple dark:text-disha-purple-light"
              >
                डेमो देखो
              </button>
            </div>

            {records.length > 0 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="नोट्स खोजो…"
                  aria-label="नोट्स खोजो"
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 pl-9 pr-3 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-disha-purple"
                />
              </div>
            )}

            {filtered.length === 0 ? (
              <div className="rounded-[20px] border border-dashed border-slate-300 dark:border-ink-600 bg-white/60 dark:bg-ink-800/60 p-6 text-center">
                <BookOpen className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
                  {records.length === 0 ? 'अभी कोई नोट्स नहीं हैं' : 'कोई नोट्स नहीं मिला'}
                </p>
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  {records.length === 0 ? 'ऊपर वीडियो का लिंक डालकर पहला नोट्स बनाओ — या डेमो आज़माओ।' : 'दूसरा शब्द खोजकर देखो।'}
                </p>
              </div>
            ) : (
              filtered.map((record) => {
                const validThumb = /^[A-Za-z0-9_-]{11}$/.test(record.videoId)
                const confirming = confirmDeleteId === record.id
                return (
                  <article
                    key={record.id}
                    className="flex gap-3 rounded-[22px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-3 shadow-card transition-ui active:scale-[0.995]"
                  >
                    <div className="relative h-[76px] w-[120px] shrink-0 overflow-hidden rounded-2xl bg-slate-100 dark:bg-ink-700">
                      {validThumb ? (
                        <img
                          src={youtubeThumb(record.videoId, 'mq')}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-disha-purple to-disha-purple-deep text-white">
                          <Play className="h-6 w-6" />
                        </div>
                      )}
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white">
                          <Play className="ml-0.5 h-3.5 w-3.5" />
                        </span>
                      </span>
                      {record.data.durationSec > 0 && (
                        <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {formatDuration(record.data.durationSec, 'hi')}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 font-hindi text-sm font-bold leading-snug text-slate-900 dark:text-white">{record.data.title}</h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        <span className="rounded-full bg-disha-purple/10 dark:bg-disha-purple-light/15 px-2 py-0.5 text-[10px] font-bold text-disha-purple dark:text-disha-purple-light">
                          {langLabel(record.data.language)}
                        </span>
                        <span className="rounded-full bg-slate-100 dark:bg-ink-700 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                          {record.data.sections.length} अध्याय
                        </span>
                        <span className="rounded-full bg-slate-100 dark:bg-ink-700 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                          {record.data.mcqs.length} MCQ
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500">{relativeDate(record.createdAt, 'hi')}</span>
                      </div>
                      {confirming ? (
                        <div className="mt-2 flex items-center gap-2">
                          <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">पक्का मिटाएँ?</span>
                          <button
                            type="button"
                            onClick={() => void handleDelete(record.id)}
                            className="min-h-[36px] rounded-lg bg-rose-600 px-3 text-xs font-bold text-white"
                          >
                            हाँ, मिटाओ
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] rounded-lg bg-slate-100 dark:bg-ink-700 px-3 text-xs font-bold text-slate-700 dark:text-slate-200"
                          >
                            रहने दो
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
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-gradient-to-r from-disha-purple to-disha-purple-deep px-3.5 text-xs font-bold text-white shadow-[0_8px_18px_-8px_rgba(112,69,216,0.7)] transition-ui active:scale-95"
                          >
                            खोलो <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(record.id)}
                            aria-label={`नोट्स मिटाओ: ${record.data.title}`}
                            className="flex h-[38px] w-[38px] items-center justify-center rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-500 dark:text-slate-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                )
              })
            )}
          </section>
        </div>
      )}

      {view === 'processing' && (
        <div className="mt-6 space-y-4">
          <section className="rounded-[24px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-6 text-center shadow-card">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[22px] bg-gradient-to-br from-disha-purple to-disha-purple-deep shadow-[0_14px_30px_-10px_rgba(112,69,216,0.7)]">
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
                        : 'border border-slate-300 dark:border-ink-600 text-slate-400 dark:text-slate-500'
                  }`}>
                    {i < step ? <Check className="h-3.5 w-3.5" /> : i === step ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                  </span>
                  <p className={`pt-0.5 text-sm ${i < step ? 'text-emerald-600 dark:text-emerald-400' : i === step ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>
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
          <section className="rounded-[24px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-6 text-center shadow-card">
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
                <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                  {resultCorrect}<span className="text-base text-slate-400">/{resultTotal}</span>
                </p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">सही उत्तर</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                {resultCorrect} सही
              </span>
              <span className="rounded-full bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                {lastResult.wrongPositions.length} गलत
              </span>
              <span className="rounded-full bg-slate-100 dark:bg-ink-700 px-2.5 py-1 text-[11px] font-bold text-slate-500 dark:text-slate-300">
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
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{mcq.question}</p>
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
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => void printNotes(active)}
              className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-disha-purple to-disha-purple-deep text-sm font-bold text-white shadow-[0_12px_28px_-10px_rgba(112,69,216,0.7)] transition-ui active:scale-[0.99]"
            >
              <Printer className="h-4.5 w-4.5" /> PDF बनाओ / प्रिंट करो
            </button>
          </div>
          <p className="text-center text-xs text-slate-400 dark:text-slate-500 print:hidden">
            प्रिंट डायलॉग में "Save as PDF" चुनो — A4 हैंडआउट तैयार हो जाएगा।
          </p>
          <NotesPrintSheet record={active} />
        </div>
      )}
    </div>
  )
}
