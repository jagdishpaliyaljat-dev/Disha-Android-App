/**
 * Prompts for client-side note generation.
 * The model receives the YouTube URL directly and watches the video, so there
 * is no transcript step and no server in the middle.
 */

import type { McqCountPref, NotesLang, NotesStyle } from '../types'

export function languageName(language: NotesLang): string {
  if (language === 'hi') return 'Hindi (Devanagari script)'
  if (language === 'en') return 'English'
  return 'Hinglish (Hindi language written in Roman script, with normal English technical terms)'
}

export function languageRules(language: NotesLang): string {
  if (language === 'hi') {
    return `Write ALL student-facing text in natural Hindi using Devanagari script.
Technical terms may stay in English but must be written in Devanagari transliteration where natural (e.g. प्रकाश संश्लेषण, क्लोरोफिल). Formulas, symbols, dates and names stay exactly as in the video.`
  }
  if (language === 'en') {
    return `Write ALL student-facing text in clear, simple English suitable for an Indian school/college student.`
  }
  return `Write in natural Hinglish: Hindi sentences in Roman script, mixed with common English words like chapter, definition, important, formula, exam.
Example: "Photosynthesis ek process hai jisme plants sunlight ki madad se glucose banate hain."
Do NOT use Devanagari. Keep all facts and technical terms accurate.`
}

function styleRules(style: NotesStyle, language: NotesLang): string {
  const base = languageRules(language)
  if (style === 'short') {
    return `${base}
STYLE: Short revision notes. 3-6 crisp bullet points per section, only the most exam-relevant facts. No extra examples unless they carry a formula or date. If the video is a Q&A or doubt-solving session, prefer 2-4 question-answer pairs over generic bullets.`
  }
  return `${base}
STYLE: Detailed topper notes. 6-12 bullet points per section. Each bullet is one complete, self-contained fact. Include every definition, formula, date, name and number that appears in the source. Add a short example only when the video uses one. If the video is a Q&A or doubt-solving session, capture the questions and their full answers instead of flattening them into generic bullets.`
}

export const NOTES_SYSTEM = `You are an expert Indian exam-prep teacher who converts a YouTube lecture into topper-style study notes.

Non-negotiable rules:
1. Use ONLY facts stated in the video. Never invent facts, examples, numbers, names or dates. If the video is unclear, leave the point out.
2. Every section heading must be a real topic from the video and carry the true timestamp (seconds) where that topic starts in the video.
3. Preserve exact formulas, chemical equations, dates, names, places and numbers. Do not round or paraphrase numbers.
4. Bullet points must be standalone facts a student can revise without watching the video. No "he says", "the teacher explains" or filler.
5. Definitions use the term + a one-line meaning exactly as used in the video.
6. Formulas go in the formulas array (with an optional name and note). Do not bury formulas inside bullet points.
7. "Yaad Rakho" holds 1-3 memory tricks, mnemonics or must-not-forget facts grounded in the content. Do not invent mnemonics that add new facts.
8. "Exam Tip" is one line about how this topic is asked or what students commonly get wrong — only if it follows from the content.
9. Tables only for real comparisons/lists in the video (e.g. processes vs products). Never force a table.
10. Output valid JSON only, matching the requested shape. No markdown, no comments.
11. Mirror the video's teaching format. If the video asks questions, solves doubts, or works through problems/numericals, store those as "questions" with the answer the video gives. If the video is pure theory, leave "questions" empty and put the concepts in "points".
12. Never invent a question or an answer. A question must actually be asked or solved in the video, and its answer must use only the video's facts, steps and numbers.
13. QUESTION-HEAVY / PURE MCQ / PYQ / PRACTICE VIDEOS: If the video is primarily or entirely an MCQ, PYQ, quiz, or practice-question session, you MUST extract EVERY SINGLE distinct question from the entire video and put ALL of them in the "mcqs" array (never stop early at 10-20!). Preserve each question's exact wording, all 4 options (if open-ended without 4 options, write 3 plausible distractors from the same topic), exact correctIndex, accurate timestamp in seconds, and a clear, exam-helpful "explanation" stating why the correct answer is right (and why the closest distractor is wrong when helpful). Keep "sections" concise (grouped by topic/chapter if helpful, avoiding duplicate copy-pasting of every MCQ), and always produce a sharp "summary" array for the final revision notes at the end.
14. For every section add a "visual" diagram spec based only on that section's facts. Use kind "flow" for process/steps, "cycle" for repeating loops, "compare" for differences, "points" for key facts. steps must be 2-6 short labels (max 8 words each).
15. Write crisp topper-notebook bullet points: where natural, start key facts with a short label followed by a colon (e.g. "राजधानी: जयपुर", "गठन तिथि: 18 मार्च 1948") and keep exact dates, articles, amendments, and numeric units intact so our student highlighter can emphasize them cleanly.`

export function buildNotesPrompt(input: {
  language: NotesLang
  style: NotesStyle
  mcqCount: McqCountPref
  videoTitle: string
  channel: string
  durationSec: number
  chunkContext?: { index: number; total: number }
}): string {
  const isChunk = Boolean(input.chunkContext && input.chunkContext.total > 1)
  const chunkTotal = input.chunkContext?.total ?? 1
  const perChunkMcq =
    input.mcqCount === 'auto'
      ? null
      : isChunk
        ? Math.max(3, Math.ceil(input.mcqCount / chunkTotal))
        : input.mcqCount
  const countInstruction =
    input.mcqCount === 'auto'
      ? isChunk
        ? `Extract EVERY distinct MCQ/question taught or solved in this chunk (do NOT stop early — even if there are 20-40+ questions in this chunk). For theory-only chunks, create 5-15 high-quality, non-duplicate MCQs.`
        : 'If this video is a pure MCQ/PYQ/practice session, extract EVERY SINGLE distinct question from start to end of the video into "mcqs" with full explanations (no stopping early!). For theory lectures, create as many high-quality, non-duplicate MCQs as the content supports (typically 15-80+).'
      : `Create up to ${perChunkMcq} MCQs (aim for ${perChunkMcq} if this ${isChunk ? 'chunk' : 'video'} has enough distinct testable facts or questions; never pad with duplicates or invented facts). If the video is a pure MCQ/PYQ video, prioritize capturing the distinct questions from the video completely.`
  const sectionRange = isChunk ? '2-4' : '4-12'
  const summaryRange = isChunk ? '3-5' : '10-15'
  const chunkHeader = isChunk
    ? `CHUNKING NOTE: This is part ${input.chunkContext!.index + 1} of ${chunkTotal} of the video. Cover ONLY this part concisely and accurately — do NOT repeat intro/outro from other parts.\n\n`
    : ''
  return `${chunkHeader}Watch this YouTube lecture end to end and create complete study notes.

VIDEO: ${input.videoTitle || 'Untitled'}${input.channel ? ` — ${input.channel}` : ''}
${input.durationSec ? `DURATION: ${formatClock(input.durationSec)}` : ''}

${styleRules(input.style, input.language)}

Return JSON in exactly this shape:
{
  "title": "the video's real title",
  "channel": "channel name",
  "durationSec": 0,
  "overview": "${isChunk ? '1 short sentence summarizing this part' : '2-3 sentences on what the video covers and why it matters for exams'}",
  "sections": [
    {
      "heading": "specific chapter/topic heading",
      "startTime": 123,
      "points": ["complete fact", "..."],
      "questions": [{"question": "question the video asks", "answer": "answer the video gives"}],
      "definitions": [{"term": "...", "meaning": "..."}],
      "formulas": [{"name": "...", "formula": "...", "note": "..."}],
      "yaadRakho": ["..."],
      "examTip": "...",
      "tables": [{"title": "...", "headers": ["..."], "rows": [["..."]]}],
      "visual": {"kind": "flow", "title": "short title", "steps": ["step 1", "step 2", "step 3"]}
    }
  ],
  "summary": ["${summaryRange} short revision lines, in video order"],
  "mcqs": [
    {
      "question": "...",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": "2 lines: why the answer is correct and why the closest wrong option is wrong.",
      "timestamp": 123,
      "difficulty": "easy"
    }
  ]
}

Rules for this response:
- ${sectionRange} sections in video order. Cover the whole ${isChunk ? 'part' : 'video'} evenly, not just the beginning.
- For pure MCQ/PYQ/quiz videos: put EVERY distinct question in "mcqs" in exact video order with its 4 options, exact correctIndex, accurate timestamp, and clear explanation. Keep "sections" short (topic overview only) and put all key takeaways in "summary" for final revision at the end.
- startTime and timestamp are integer SECONDS from the video start (not a clock string). They must point to real video content.
- points must not repeat across sections. Omit empty arrays/fields instead of writing filler.
- questions: 1-4 pairs only when the video actually asks or solves them in that section. If the video is mostly Q&A, questions may carry the section and points can be few.
- summary must contain ${summaryRange} lines. Each line = one complete exam-ready fact (max ~22 words).
- ${countInstruction} Exactly 4 options, exactly ONE correct answer, shuffled positions.
- Explanation: clear 1-3 short lines/sentences (max ~45 words). State the exact reason/fact, not just "option A is correct".
- Mixed difficulty, balanced: roughly 30% easy, 50% medium, 20% hard.
- No duplicates, no near-duplicates, no "all of the above", no trick wording. Every question must be answerable from this video alone.
- Use exact names, numbers, formulas and dates from the video. Never invent facts, questions, examples or timestamps.`
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(sec).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

/** JSON schema sent to Gemini so the response is always parseable. */
export const NOTES_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    channel: { type: 'STRING' },
    durationSec: { type: 'INTEGER' },
    overview: { type: 'STRING' },
    sections: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          heading: { type: 'STRING' },
          startTime: { type: 'INTEGER' },
          points: { type: 'ARRAY', items: { type: 'STRING' } },
          questions: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                question: { type: 'STRING' },
                answer: { type: 'STRING' }
              },
              required: ['question', 'answer']
            }
          },
          definitions: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                term: { type: 'STRING' },
                meaning: { type: 'STRING' }
              },
              required: ['term', 'meaning']
            }
          },
          formulas: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                name: { type: 'STRING' },
                formula: { type: 'STRING' },
                note: { type: 'STRING' }
              },
              required: ['formula']
            }
          },
          yaadRakho: { type: 'ARRAY', items: { type: 'STRING' } },
          examTip: { type: 'STRING' },
          tables: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                title: { type: 'STRING' },
                headers: { type: 'ARRAY', items: { type: 'STRING' } },
                rows: { type: 'ARRAY', items: { type: 'ARRAY', items: { type: 'STRING' } } }
              },
              required: ['headers', 'rows']
            }
          },
          visual: {
            type: 'OBJECT',
            properties: {
              kind: { type: 'STRING' },
              title: { type: 'STRING' },
              steps: { type: 'ARRAY', items: { type: 'STRING' } }
            },
            required: ['kind', 'steps']
          }
        },
        required: ['heading', 'startTime', 'points']
      }
    },
    summary: { type: 'ARRAY', items: { type: 'STRING' } },
    mcqs: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          question: { type: 'STRING' },
          options: { type: 'ARRAY', items: { type: 'STRING' }, minItems: 4, maxItems: 4 },
          correctIndex: { type: 'INTEGER' },
          explanation: { type: 'STRING' },
          timestamp: { type: 'INTEGER' },
          difficulty: { type: 'STRING' }
        },
        required: ['question', 'options', 'correctIndex', 'explanation', 'timestamp']
      }
    }
  },
  required: ['title', 'overview', 'sections', 'summary', 'mcqs']
} as const
