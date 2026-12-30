/**
 * AI Video Notes engine (DISHA integration of NoteTube-AI).
 *
 * - Notes/attempts/usage live ONLY on the user's device (IndexedDB via localdb).
 * - Generation goes through the existing DISHA `ai-gateway` Supabase Edge
 *   Function (action "video_notes"): the server picks a key from the Admin
 *   AI key pool, so no API key ever reaches the student app.
 * - Demo mode produces a small built-in sample so every screen can be tried
 *   before the gateway action is deployed.
 */

import { supabase, SUPABASE_URL, SUPABASE_ANON_KEY } from '../../../lib/supabase'
import { buildNotesPrompt, NOTES_RESPONSE_SCHEMA, NOTES_SYSTEM } from './ai/prompts'
import { assertNotes, normalizeGeneratedNotes } from './ai/schema'
import { kvGet, kvSet } from './localdb'
import { youtubeThumb, uid } from './format'
import { AppError, type Attempt, type GenerateOptions, type NoteRecord, type NotesData } from './types'

const NOTES_KEY = 'notes'
const ATTEMPTS_KEY = 'attempts'

export interface VideoMetaLite {
  videoId: string
  title: string
  channel: string
  thumbnail: string
  durationSec?: number
}

export async function fetchVideoMeta(videoId: string): Promise<VideoMetaLite> {
  const fallback: VideoMetaLite = { videoId, title: '', channel: '', thumbnail: youtubeThumb(videoId) }
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
    )
    if (!res.ok) return fallback
    const data = (await res.json().catch(() => null)) as { title?: string; author_name?: string } | null
    return {
      videoId,
      title: typeof data?.title === 'string' ? data.title : '',
      channel: typeof data?.author_name === 'string' ? data.author_name : '',
      thumbnail: youtubeThumb(videoId)
    }
  } catch {
    return fallback
  }
}

function extractJson(text: string): string {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  const sliced = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned
  // Strip trailing commas before closing braces/brackets and illegal control chars
  return sliced
    .replace(/,\s*([}\]])/g, '$1')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
}

export interface ServerBillingInfo {
  coinsCharged?: number
  coinBalance?: number
}

export interface GenerateInput {
  videoId: string
  url: string
  options: GenerateOptions
  signal?: AbortSignal
  /** Student's own Gemini key (ApiSettings personal_keys). When present,
   *  generation goes browser-direct (NoteTube design, 9-min timeout) so
   *  long lectures work; the Admin pool path is time-limited by the
   *  Edge Function wall clock and suits shorter videos. */
  personalKey?: string
  /** Optional pre-fetched oEmbed metadata from the preview card so we skip
   *  a duplicate network round-trip before starting generation. */
  initialMeta?: { title?: string; channel?: string; durationSec?: number }
  /** Optional callback fired when ai-gateway returns authoritative billing info. */
  onServerBilling?: (billing: ServerBillingInfo) => void
}

interface GatewayPayload {
  text?: string
  error?: string
  code?: string
  hasCaptions?: boolean
  geminiAvailable?: boolean
  chunkCount?: number
  durationSec?: number
  coinsCharged?: number
  coinBalance?: number
  unlimitedByCoins?: boolean
  endReached?: boolean
  provider?: string
  model?: string
}

async function gatewayPost(body: Record<string, unknown>, signal?: AbortSignal): Promise<GatewayPayload> {
  let authToken = SUPABASE_ANON_KEY
  try {
    const { data } = await supabase.auth.getSession()
    if (data?.session?.access_token) authToken = data.session.access_token
  } catch {
    /* guest mode fallback — server enforces LOGIN_REQUIRED */
  }
  let res: Response
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/ai-gateway`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${authToken}`
      },
      signal,
      body: JSON.stringify(body)
    })
  } catch (err) {
    if (signal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
    throw new AppError('NETWORK', err instanceof Error ? err.message : 'Network request failed')
  }
  const payload = (await res.json().catch(() => null)) as GatewayPayload | null
  if (!res.ok) {
    const msg = payload?.error || `Notes service error (HTTP ${res.status})`
    if (payload?.code === 'LOGIN_REQUIRED' || res.status === 401) {
      throw new AppError('API_KEY_INVALID', payload?.error || 'Video Notes banane ke liye pehle login karo.')
    }
    if (payload?.code === 'INSUFFICIENT_COINS' || res.status === 402) {
      throw new AppError('RATE_LIMITED', payload?.error || 'Coins khatam ho gaye hain. Short Ad dekhkar free coins paao.')
    }
    if (payload?.code === 'OUTPUT_TRUNCATED') {
      throw new AppError('AI_FAILED', payload?.error || 'Notes bahut lambe hone ke karan beech me cut gaye — Short style ya kam MCQs try karo.')
    }
    if (res.status === 546 || res.status === 504 || res.status === 408) {
      throw new AppError(
        'AI_FAILED',
        payload?.error || 'Video bahut lamba ya slow hai — server time limit aa gaya. Chhota lecture try karo ya apni Personal Gemini Key lagao.'
      )
    }
    if (res.status === 429) throw new AppError('RATE_LIMITED', msg)
    if (payload?.code === 'SERVER_AI_NOT_CONFIGURED') throw new AppError('API_KEY_INVALID', msg)
    if (payload?.code === 'VIDEO_UNSUPPORTED') throw new AppError('UNAVAILABLE', msg)
    throw new AppError('AI_FAILED', msg)
  }
  return payload ?? {}
}

function parseGatewayJson(text: string | undefined): Record<string, unknown> {
  if (!text?.trim()) throw new AppError('AI_FAILED', 'AI ne khali jawab diya. Dobara try karo.')
  try {
    return JSON.parse(extractJson(text)) as Record<string, unknown>
  } catch {
    throw new AppError('AI_FAILED', 'AI ka jawab sahi format me nahi aaya. Dobara try karo.')
  }
}

/**
 * Direct browser -> Gemini call with the student's OWN key (NoteTube design).
 * Uses `thinkingLevel: "MINIMAL"` for Gemini 3.x and `thinkingBudget: 0` for
 * older 2.5 models, with an automatic fallback retry if a model rejects
 * `thinkingConfig`. AQ/OAuth keys get one Bearer retry (NoteTube pattern).
 */
async function generateDirectWithUserKey(
  input: GenerateInput,
  prompt: string,
  meta: VideoMetaLite
): Promise<NotesData> {
  const apiKey = (input.personalKey || '').trim()
  const { language, style, mcqCount } = input.options
  const maxOutputTokens = mcqCount === 'auto' || (typeof mcqCount === 'number' && mcqCount > 30) ? 65536 : 32768
  const thinkingForModel = (model: string) =>
    /^gemini-3\./i.test(model) || model === 'gemini-flash-lite-latest'
      ? { thinkingConfig: { thinkingLevel: 'MINIMAL' } }
      : { thinkingConfig: { thinkingBudget: 0 } }
  const makeBody = (model: string, fastThinking: boolean) => JSON.stringify({
    systemInstruction: { parts: [{ text: NOTES_SYSTEM }] },
    contents: [
      { role: 'user', parts: [{ file_data: { file_uri: input.url } }, { text: prompt }] }
    ],
    generationConfig: {
      temperature: 0.35,
      topP: 0.95,
      maxOutputTokens,
      responseMimeType: 'application/json',
      responseSchema: NOTES_RESPONSE_SCHEMA,
      ...(fastThinking ? thinkingForModel(model) : {})
    }
  })
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 540_000)
  const onAbort = () => controller.abort()
  input.signal?.addEventListener('abort', onAbort, { once: true })
  let lastMsg = 'AI ne jawab nahi diya. Dobara try karo.'
  // Prefer ultra-fast lite model for short revision notes; standard flash for detailed notes.
  const models =
    style === 'short'
      ? ['gemini-3.5-flash-lite', 'gemini-flash-latest']
      : ['gemini-flash-latest', 'gemini-3.5-flash-lite']
  try {
    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
      let body = makeBody(model, true)
      let res: Response
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          signal: controller.signal,
          body
        })
        if (res.status === 400) {
          const peek = (await res.clone().json().catch(() => null)) as { error?: { message?: string } } | null
          const peekMsg = peek?.error?.message || ''
          const isKey400 = /api key not valid|api_key_invalid|api key expired|api_key_service_blocked/i.test(peekMsg)
          const isToken400 = /exceeds the maximum number of tokens|input token count|context length/i.test(peekMsg)
          if (!isKey400 && !isToken400) {
            body = makeBody(model, false)
            res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
              signal: controller.signal,
              body
            })
          }
        }
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          const peek = (await res.clone().json().catch(() => null)) as { error?: { message?: string } } | null
          const peekMsg = peek?.error?.message || ''
          const keyRejected = res.status !== 400 || /api key not valid|api_key_invalid|api key expired/i.test(peekMsg)
          if (keyRejected) {
            res = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
              signal: controller.signal,
              body
            })
          }
        }
      } catch (err) {
        if (input.signal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
        if (controller.signal.aborted) {
          throw new AppError('AI_FAILED', 'AI ko bahut samay laga — chhota video try karo ya dobara try karo.')
        }
        throw new AppError('NETWORK', err instanceof Error ? err.message : 'Network request failed')
      }
      const data = (await res.json().catch(() => null)) as {
        error?: { message?: string }
        promptFeedback?: { blockReason?: string }
        candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[]
      } | null
      if (!res.ok) {
        lastMsg = data?.error?.message || `Gemini HTTP ${res.status}`
        if (res.status === 404 || res.status === 503) continue
        if (res.status === 401 || res.status === 403) throw new AppError('API_KEY_INVALID', lastMsg)
        if (res.status === 429) throw new AppError('RATE_LIMITED', lastMsg)
        if (res.status === 400 && /exceeds the maximum number of tokens|input token count|context length/i.test(lastMsg)) {
          throw new AppError('UNAVAILABLE', 'Yeh video bahut lamba hai (AI token limit se zyada). Chhota lecture try karo.')
        }
        if (res.status === 400) {
          throw new AppError('UNAVAILABLE', 'Yeh YouTube video AI ke liye available nahi hai (private, unlisted, live stream ya unsupported ho sakta hai).')
        }
        throw new AppError('AI_FAILED', lastMsg)
      }
      if (data?.promptFeedback?.blockReason) {
        throw new AppError('AI_FAILED', `Gemini ne is video ko rok diya (${data.promptFeedback.blockReason}). Dusra video try karo.`)
      }
      const text = (data?.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join('')
      if (!text.trim()) throw new AppError('AI_FAILED', 'AI ne khali jawab diya. Dobara try karo.')
      const knownDuration = Math.max(0, Number(input.initialMeta?.durationSec || meta.durationSec || 0))
      const notes = normalizeGeneratedNotes(parseGatewayJson(text), {
        videoId: input.videoId,
        title: meta.title || 'YouTube video',
        channel: meta.channel,
        thumbnail: meta.thumbnail,
        durationSec: knownDuration,
        language,
        style,
        mcqCount
      })
      if (!notes.durationSec) {
        const inferred = Math.max(
          0,
          ...notes.sections.map((s) => Number(s.startTime) || 0),
          ...notes.mcqs.map((m) => Number(m.timestamp) || 0)
        )
        if (inferred > 0) notes.durationSec = inferred
      }
      assertNotes(notes)
      return notes
    }
    throw new AppError('AI_FAILED', lastMsg)
  } finally {
    window.clearTimeout(timer)
    input.signal?.removeEventListener('abort', onAbort)
  }
}

/** Merges per-chunk raw JSON pieces into one raw notes object for the sanitizer. */
function mergeChunkRaws(raws: Record<string, unknown>[], maxMcqs?: number): Record<string, unknown> {
  let title = ''
  let overview = ''
  const sections: unknown[] = []
  const summary: string[] = []
  const seenSummary = new Set<string>()
  const mcqs: unknown[] = []
  const seenMcq = new Set<string>()
  for (const raw of raws) {
    if (!title && typeof raw.title === 'string') title = raw.title
    if (!overview && typeof raw.overview === 'string') overview = raw.overview
    if (Array.isArray(raw.sections)) sections.push(...raw.sections)
    if (Array.isArray(raw.summary)) {
      for (const line of raw.summary) {
        if (typeof line !== 'string') continue
        const key = line.trim().toLowerCase()
        if (!key || seenSummary.has(key)) continue
        seenSummary.add(key)
        summary.push(line)
      }
    }
    if (Array.isArray(raw.mcqs)) {
      for (const mcq of raw.mcqs) {
        const q = (mcq as { question?: unknown })?.question
        if (typeof q !== 'string') continue
        const key = q.trim().toLowerCase()
        if (seenMcq.has(key)) continue
        seenMcq.add(key)
        mcqs.push(mcq)
      }
    }
  }
  const cappedMcqs = typeof maxMcqs === 'number' && maxMcqs > 0 ? mcqs.slice(0, maxMcqs) : mcqs
  return { title, overview, sections, summary: summary.slice(0, 15), mcqs: cappedMcqs }
}

const CHUNK_CONCURRENCY = 3

/**
 * One generation, orchestrated in parallel chunks when captions exist:
 * plan (in parallel with metadata) -> bounded parallel chunk calls
 * (up to 3 at once, scaled output quotas) -> merge -> sanitize.
 */
export async function generateNotesViaGateway(
  input: GenerateInput,
  onProgress?: (doneChunks: number, totalChunks: number) => void,
  onNotice?: (message: string) => void
): Promise<NotesData> {
  const { language, style, mcqCount } = input.options
  const hasInitialMeta = Boolean(input.initialMeta?.title?.trim())
  const metaPromise: Promise<VideoMetaLite> = hasInitialMeta
    ? Promise.resolve({
        videoId: input.videoId,
        title: input.initialMeta!.title!.trim(),
        channel: (input.initialMeta?.channel || '').trim(),
        thumbnail: youtubeThumb(input.videoId),
        durationSec: input.initialMeta?.durationSec
      })
    : fetchVideoMeta(input.videoId)

  // Student's own key present: go direct (long videos work; no Edge limit).
  if (input.personalKey?.trim()) {
    onProgress?.(0, 1)
    const meta = await metaPromise
    const knownDuration = Math.max(0, Number(input.initialMeta?.durationSec || meta.durationSec || 0))
    const prompt = buildNotesPrompt({
      language,
      style,
      mcqCount,
      videoTitle: meta.title,
      channel: meta.channel,
      durationSec: knownDuration
    })
    const notes = await generateDirectWithUserKey(input, prompt, meta)
    onProgress?.(1, 1)
    return notes
  }

  // Keep output budget balanced inside Supabase Edge Function wall-clock limits.
  const maxOutputTokens =
    mcqCount === 'auto'
      ? 32_768
      : style === 'short' && typeof mcqCount === 'number' && mcqCount <= 20
        ? 16_384
        : 24_576
  const makeBaseBody = (promptText: string): Record<string, unknown> => ({
    action: 'video_notes',
    videoUrl: input.url,
    videoId: input.videoId,
    prompt: promptText,
    systemPrompt: NOTES_SYSTEM,
    responseSchema: NOTES_RESPONSE_SCHEMA,
    maxOutputTokens
  })

  const reportBilling = (p: GatewayPayload | null | undefined) => {
    if (!p) return
    const coinsCharged = typeof p.coinsCharged === 'number' && Number.isFinite(p.coinsCharged) ? p.coinsCharged : undefined
    const coinBalance = typeof p.coinBalance === 'number' && Number.isFinite(p.coinBalance) ? p.coinBalance : undefined
    if (coinsCharged !== undefined || coinBalance !== undefined) {
      input.onServerBilling?.({ coinsCharged, coinBalance })
    }
  }

  const inferDuration = (notes: NotesData): NotesData => {
    if ((notes.durationSec ?? 0) > 0) return notes
    const inferred = Math.max(
      0,
      ...notes.sections.map((s) => Number(s.startTime) || 0),
      ...notes.mcqs.map((m) => Number(m.timestamp) || 0)
    )
    if (inferred > 0) notes.durationSec = inferred
    return notes
  }

  const initialDuration = Math.max(0, Number(input.initialMeta?.durationSec || 0))
  // Kick off lightweight plan check in parallel with metadata fetch (zero waterfall).
  const placeholderPrompt = buildNotesPrompt({
    language,
    style,
    mcqCount,
    videoTitle: input.initialMeta?.title?.trim() || '',
    channel: (input.initialMeta?.channel || '').trim(),
    durationSec: initialDuration
  })
  const planPromise = gatewayPost({ ...makeBaseBody(placeholderPrompt), mode: 'plan' }, input.signal).catch((err) => {
    if (err instanceof AppError && (err.code === 'RATE_LIMITED' || err.code === 'API_KEY_INVALID')) throw err
    return null
  })

  const [meta, plan] = await Promise.all([metaPromise, planPromise])
  reportBilling(plan)
  const resolvedDuration = Math.max(
    0,
    Number(plan?.durationSec || input.initialMeta?.durationSec || meta.durationSec || 0)
  )
  const fullPrompt = buildNotesPrompt({
    language,
    style,
    mcqCount,
    videoTitle: meta.title,
    channel: meta.channel,
    durationSec: resolvedDuration
  })
  const baseBody = makeBaseBody(fullPrompt)
  const normalizeOpts = {
    videoId: input.videoId,
    title: meta.title || 'YouTube video',
    channel: meta.channel,
    thumbnail: meta.thumbnail,
    durationSec: resolvedDuration,
    language,
    style,
    mcqCount
  }

  if (plan?.hasCaptions && typeof plan.chunkCount === 'number' && plan.chunkCount > 0) {
    const total = plan.chunkCount
    onProgress?.(0, total)
    const raws: (Record<string, unknown> | null)[] = new Array(total).fill(null)
    const chunkErrors: unknown[] = []
    let nextIndex = 0
    let doneCount = 0
    const workerCount = Math.min(CHUNK_CONCURRENCY, total)

    const runChunkWithRetry = async (idx: number, chunkPrompt: string): Promise<Record<string, unknown>> => {
      let lastErr: unknown
      for (let attempt = 0; attempt < 2; attempt++) {
        if (input.signal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
        try {
          const chunkPayload = await gatewayPost(
            { ...makeBaseBody(chunkPrompt), mode: 'chunk', chunkIndex: idx, chunkCount: total },
            input.signal
          )
          reportBilling(chunkPayload)
          return parseGatewayJson(chunkPayload.text)
        } catch (err) {
          lastErr = err
          const nonRetryable =
            err instanceof AppError && (err.code === 'API_KEY_INVALID' || err.code === 'UNAVAILABLE')
          if (nonRetryable || attempt === 1) throw err
          await new Promise((r) => setTimeout(r, 800))
        }
      }
      throw lastErr
    }

    const worker = async () => {
      while (true) {
        if (input.signal?.aborted) throw new AppError('AI_FAILED', 'Generation cancelled')
        const idx = nextIndex++
        if (idx >= total) return
        const chunkPrompt = buildNotesPrompt({
          language,
          style,
          mcqCount,
          videoTitle: meta.title,
          channel: meta.channel,
          durationSec: resolvedDuration,
          chunkContext: { index: idx, total }
        })
        try {
          raws[idx] = await runChunkWithRetry(idx, chunkPrompt)
        } catch (err) {
          if (input.signal?.aborted || (err instanceof AppError && err.code === 'API_KEY_INVALID')) {
            throw err
          }
          chunkErrors.push(err)
        }
        doneCount++
        onProgress?.(doneCount, total)
      }
    }

    await Promise.all(Array.from({ length: workerCount }, () => worker()))
    const goodRaws = raws.filter((r): r is Record<string, unknown> => r !== null)
    const minRequired = total >= 3 ? Math.ceil(total * 0.7) : total
    if (goodRaws.length < minRequired) {
      throw chunkErrors[0] || new AppError('AI_FAILED', 'Notes generate nahi ho sake. Dobara try karo.')
    }
    if (goodRaws.length < total) {
      const skipped = total - goodRaws.length
      onNotice?.(`${skipped} chhota hissa skip hua (timeout), baaki poore notes & MCQs taiyaar hain!`)
    }
    const notes = inferDuration(
      normalizeGeneratedNotes(
        mergeChunkRaws(goodRaws, typeof mcqCount === 'number' ? mcqCount : undefined),
        normalizeOpts
      )
    )
    assertNotes(notes)
    return notes
  }

  // No usable captions: one-shot native Gemini watch via the Admin pool.
  const payload = await gatewayPost(baseBody, input.signal)
  reportBilling(payload)
  const finalDuration = Math.max(resolvedDuration, Number(payload.durationSec || 0))
  const notes = inferDuration(
    normalizeGeneratedNotes(parseGatewayJson(payload.text), {
      ...normalizeOpts,
      durationSec: finalDuration
    })
  )
  assertNotes(notes)
  return notes
}

// ---------------------------------------------------------------------------
// Device-only store (notes/attempts live on the student's phone, never cloud)
// ---------------------------------------------------------------------------

export async function listNotes(): Promise<NoteRecord[]> {
  const notes = await kvGet<NoteRecord[]>(NOTES_KEY, [])
  return [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function getNote(id: string): Promise<NoteRecord | null> {
  const notes = await kvGet<NoteRecord[]>(NOTES_KEY, [])
  return notes.find((n) => n.id === id) ?? null
}

export async function findCachedNote(
  videoId: string,
  language: NotesData['language'],
  style: NotesData['style'],
  mcqCount: GenerateOptions['mcqCount']
): Promise<NoteRecord | null> {
  const notes = await kvGet<NoteRecord[]>(NOTES_KEY, [])
  return (
    notes.find(
      (n) =>
        n.videoId === videoId &&
        n.data.language === language &&
        n.data.style === style &&
        (mcqCount === 'auto' ? true : n.data.mcqs.length <= Number(mcqCount) + 2)
    ) ?? null
  )
}

export async function saveNote(data: NotesData): Promise<NoteRecord> {
  const now = new Date().toISOString()
  const record: NoteRecord = {
    id: uid('note'),
    videoId: data.videoId,
    data,
    createdAt: now,
    updatedAt: now,
    origin: 'local'
  }
  const notes = await kvGet<NoteRecord[]>(NOTES_KEY, [])
  notes.unshift(record)
  await kvSet(NOTES_KEY, notes.slice(0, 200))
  return record
}

export async function deleteNote(id: string): Promise<void> {
  const notes = await kvGet<NoteRecord[]>(NOTES_KEY, [])
  await kvSet(NOTES_KEY, notes.filter((n) => n.id !== id))
  const attempts = await kvGet<Attempt[]>(ATTEMPTS_KEY, [])
  await kvSet(ATTEMPTS_KEY, attempts.filter((a) => a.notesId !== id))
}

export async function saveAttempt(attempt: Attempt): Promise<void> {
  const attempts = await kvGet<Attempt[]>(ATTEMPTS_KEY, [])
  attempts.unshift({ ...attempt, id: attempt.id || uid('att') })
  await kvSet(ATTEMPTS_KEY, attempts.slice(0, 200))
}

export async function listAttempts(notesId?: string): Promise<Attempt[]> {
  const attempts = await kvGet<Attempt[]>(ATTEMPTS_KEY, [])
  return notesId ? attempts.filter((a) => a.notesId === notesId) : attempts
}

// ---------------------------------------------------------------------------
// Demo sample (no gateway/key needed) — keeps every screen tryable.
// ---------------------------------------------------------------------------

export function buildDemoNotes(language: NotesData['language']): NotesData {
  const hi = language !== 'en'
  return {
    schemaVersion: 1,
    videoId: 'disha_demo01',
    title: hi ? 'राजस्थान के प्रमुख लोक नृत्य — REET स्पेशल' : 'Folk Dances of Rajasthan — REET Special',
    channel: 'Disha Demo Class',
    thumbnail: '',
    durationSec: 1800,
    language,
    style: 'detailed',
    overview: hi
      ? 'इस लेक्चर में राजस्थान के प्रमुख लोक नृत्यों के नाम, क्षेत्र, वेशभूषा और उनसे जुड़े परीक्षा तथ्य समझाए गए हैं। यह विषय REET और CET दोनों में बार-बार पूछा जाता है।'
      : 'This lecture explains the major folk dances of Rajasthan — their regions, costumes and exam facts. This topic is asked repeatedly in REET and CET.',
    sections: [
      {
        heading: hi ? 'घूमर नृत्य' : 'Ghoomar Dance',
        startTime: 45,
        points: hi
          ? [
              'घूमर राजस्थान का सबसे प्रसिद्ध लोक नृत्य है और राज्य नृत्य के रूप में भी जाना जाता है।',
              'यह मुख्यतः महिलाओं द्वारा तीज, गणगौर और नवरात्रि जैसे त्योहारों पर किया जाता है।',
              'घूमर की नृत्यांगनाएँ रंग-बिरंगी लंबी घेरदार लहंगा-चोली और ओढ़नी पहनती हैं।',
              'घुमाव के साथ किया जाने वाला यह नृत्य सामूहिक रूप से किया जाता है।'
            ]
          : [
              'Ghoomar is the most famous folk dance of Rajasthan and is also known as the state dance.',
              'It is mainly performed by women during festivals like Teej, Gangaur and Navratri.',
              'Dancers wear colourful wide-flared lehangas with odhni.',
              'It is a group dance performed with graceful spinning movements.'
            ],
        definitions: [
          {
            term: hi ? 'घूमर' : 'Ghoomar',
            meaning: hi ? 'महिलाओं का घेरदार नृत्य, जिसमें नर्तकियाँ गोल घूमती हुई नाचती हैं।' : 'A swirling group dance performed by women in wide-flared dresses.'
          }
        ],
        yaadRakho: [hi ? 'घूमर = राज्य नृत्य, त्योहार = तीज-गणगौर' : 'Ghoomar = State dance, festivals = Teej-Gangaur'],
        examTip: hi
          ? 'REET में घूमर का राज्य नृत्य होना सीधे पूछा गया है — इसे ज़रूर याद रखो।'
          : 'REET has directly asked that Ghoomar is the state dance — remember this.'
      },
      {
        heading: hi ? 'कालबेलिया नृत्य' : 'Kalbeliya Dance',
        startTime: 420,
        points: hi
          ? [
              'कालबेलिया नृत्य सपेरों के समुदाय द्वारा किया जाता है और सफेद-काले वस्त्रों के लिए प्रसिद्ध है।',
              'इस नृत्य को वर्ष 2010 में UNESCO की अमूर्त सांस्कृतिक विरासत सूची में शामिल किया गया।',
              'लोक गायिका गुलाबो सपेरा को कालबेलिया नृत्य को विश्व स्तर पर पहचान दिलाने का श्रेय दिया जाता है।'
            ]
          : [
              'Kalbeliya is performed by the snake-charmer community and is famous for black-and-white costumes.',
              'It was inscribed in UNESCO\'s Representative List of Intangible Cultural Heritage in 2010.',
              'Folk singer Gulabo Sapera is credited with taking Kalbeliya to the world stage.'
            ],
        yaadRakho: [hi ? 'कालबेलिया = 2010 में UNESCO सूची में शामिल' : 'Kalbeliya = UNESCO list in 2010']
      }
    ],
    summary: hi
      ? [
          'घूमर राजस्थान का राज्य नृत्य है और महिलाओं द्वारा तीज-गणगौर पर किया जाता है।',
          'कालबेलिया नृत्य सपेरा समुदाय का है और 2010 में UNESCO सूची में शामिल हुआ।',
          'गुलाबो सपेरा ने कालबेलिया को विश्व पहचान दिलाई।'
        ]
      : [
          'Ghoomar is the state dance of Rajasthan, performed by women on Teej-Gangaur.',
          'Kalbeliya belongs to the snake-charmer community and joined the UNESCO list in 2010.',
          'Gulabo Sapera took Kalbeliya to the world stage.'
        ],
    mcqs: [
      {
        question: hi ? 'राजस्थान का राज्य नृत्य कौन सा है?' : 'Which is the state dance of Rajasthan?',
        options: hi ? ['घूमर', 'कालबेलिया', 'चांग', 'तेरहताली'] : ['Ghoomar', 'Kalbeliya', 'Chang', 'Terah Taali'],
        correctIndex: 0,
        explanation: hi
          ? 'घूमर को राजस्थान का राज्य नृत्य माना जाता है। यह मुख्यतः महिलाओं द्वारा त्योहारों पर किया जाता है।'
          : 'Ghoomar is regarded as the state dance of Rajasthan. It is mainly performed by women during festivals.',
        timestamp: 45,
        difficulty: 'easy'
      },
      {
        question: hi ? 'कालबेलिया नृत्य किस वर्ष UNESCO की अमूर्त विरासत सूची में शामिल हुआ?' : 'In which year was Kalbeliya added to the UNESCO heritage list?',
        options: ['2008', '2010', '2012', '2014'],
        correctIndex: 1,
        explanation: hi
          ? 'कालबेलिया नृत्य वर्ष 2010 में UNESCO की प्रतिनिधि सूची में शामिल किया गया था।'
          : 'Kalbeliya dance was inscribed on the UNESCO Representative List in 2010.',
        timestamp: 420,
        difficulty: 'medium'
      },
      {
        question: hi ? 'कालबेलिया नृत्य को विश्व स्तर पर पहचान दिलाने का श्रेय किसे दिया जाता है?' : 'Who is credited with taking Kalbeliya to the world stage?',
        options: hi ? ['गुलाबो सपेरा', 'मांगी बाई', 'गवरी देवी', 'बन्नो बेगम'] : ['Gulabo Sapera', 'Mangi Bai', 'Gavri Devi', 'Banno Begum'],
        correctIndex: 0,
        explanation: hi
          ? 'लोक गायिका गुलाबो सपेरा ने कालबेलिया नृत्य और संगीत को अंतरराष्ट्रीय पहचान दिलाई।'
          : 'Folk singer Gulabo Sapera brought Kalbeliya dance and music international recognition.',
        timestamp: 540,
        difficulty: 'medium'
      }
    ],
    transcriptSource: 'mock',
    createdAt: new Date().toISOString()
  }
}
