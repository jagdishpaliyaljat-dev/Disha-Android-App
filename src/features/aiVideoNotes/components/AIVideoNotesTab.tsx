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
      <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</p>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={value === opt.value}
            className={`min-h-[40px] rounded-xl px-1 text-xs font-bold transition-ui ${
              value === opt.value
                ? 'bg-disha-purple text-white'
                : 'bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-200'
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

  return (
    <div className="mx-auto w-full max-w-6xl px-3 sm:px-6 lg:px-8 pt-3 sm:pt-4 pb-32 md:pb-10">
      {/* Header */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={goHomeTab}
          aria-label="पीछे"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <Youtube className="h-5 w-5 shrink-0 text-rose-600" />
            <span className="truncate">Video Notes AI</span>
            <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
              FREE
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">YouTube लिंक डालो — नोट्स, MCQ और PDF पाओ</p>
        </div>
      </div>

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
          <section className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-4 sm:p-5 shadow-xs space-y-3.5">
            <label htmlFor="ai-videonotes-link" className="text-xs font-bold text-slate-500 dark:text-slate-400">
              YOUTUBE VIDEO LINK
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
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-disha-purple text-base font-bold text-white active:scale-[0.99]"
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

          <div className="grid grid-cols-3 gap-2.5">
            {[
              { icon: Link2, title: '1. लिंक डालो', desc: 'कोई भी लेक्चर वीडियो' },
              { icon: BookOpen, title: '2. नोट्स + MCQ', desc: 'समय के साथ, हिंदी में' },
              { icon: FileDown, title: '3. PDF निकालो', desc: 'A4 हैंडआउट तैयार' },
            ].map((s) => (
              <div key={s.title} className="rounded-[18px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-3 text-center">
                <s.icon className="mx-auto h-5 w-5 text-disha-purple dark:text-disha-purple-light" />
                <p className="mt-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">{s.title}</p>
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
                    className="flex gap-3 rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-3 shadow-xs"
                  >
                    {validThumb ? (
                      <img
                        src={youtubeThumb(record.videoId, 'mq')}
                        alt=""
                        loading="lazy"
                        className="h-[72px] w-[118px] shrink-0 rounded-xl object-cover bg-slate-100 dark:bg-ink-700"
                      />
                    ) : (
                      <div className="flex h-[72px] w-[118px] shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-disha-purple to-disha-purple-deep text-white">
                        <Play className="h-6 w-6" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 dark:text-white">{record.data.title}</h3>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {relativeDate(record.createdAt, 'hi')} · {langLabel(record.data.language)} · {record.data.sections.length} अध्याय · {record.data.mcqs.length} MCQ
                        {record.data.durationSec > 0 ? ` · ${formatDuration(record.data.durationSec, 'hi')}` : ''}
                      </p>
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
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-disha-purple px-3.5 text-xs font-bold text-white"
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
          <section className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-6 text-center shadow-xs">
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-disha-purple" />
            <p className="mt-3 text-base font-bold text-slate-900 dark:text-white">{chunkProgress || PROCESSING_STEPS[step]}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              ऐप खुला रखो — AI वीडियो देखकर नोट्स बना रहा है। लंबे वीडियो में 2–5 मिनट लग सकते हैं।
            </p>
            <div className="mx-auto mt-5 max-w-sm space-y-2 text-left">
              {PROCESSING_STEPS.map((label, i) => (
                <p key={label} className={`flex items-center gap-2 text-sm ${i < step ? 'text-emerald-600 dark:text-emerald-400' : i === step ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'}`}>
                  {i < step ? <Check className="h-4 w-4 shrink-0" /> : i === step ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <span className="h-4 w-4 shrink-0 rounded-full border border-current" />}
                  {label}
                </p>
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
          <section className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-5 text-center shadow-xs">
            <Trophy className="mx-auto h-8 w-8 text-amber-500" />
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {lastResult.indices.length - lastResult.wrongPositions.length} / {lastResult.indices.length} सही
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              समय: {formatDuration(lastResult.durationSec, 'hi')}
              {lastResult.wrongPositions.length === 0 ? ' · वाह, सब सही!' : ` · ${lastResult.wrongPositions.length} गलत — इन्हें फिर खेलो`}
            </p>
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
              className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-disha-purple text-sm font-bold text-white active:scale-[0.99]"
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
