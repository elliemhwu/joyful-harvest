import type { Paragraph, Question } from './types'
import { shuffle } from './flashcards'

/** One 每日快讀: the same paragraph read three times. */
export interface SpeedRun {
  at: number
  unitId: string
  paragraphId: string
  words: number
  /** Words per minute of each reading. */
  wpm: number[]
  /** She understood it, so the speed means something. */
  ok: boolean
}

export type ChoiceQuestion = Extract<Question, { type: 'choice' }>

export const READS = 3
/** Faster than this is tapping through, not reading. */
export const TOO_FAST = 400
/** Longer paragraphs are too tiring to read three times. */
export const MAX_SENTENCES = 5
export const MAX_WORDS = 90

export const wordCount = (p: Paragraph) =>
  p.sentences.reduce((n, s) => n + (s.text.match(/[A-Za-z0-9][\w'’.,-]*/g)?.length ?? 0), 0)

export const isShort = (p: Paragraph) => p.sentences.length <= MAX_SENTENCES && wordCount(p) <= MAX_WORDS

export const wordsPerMinute = (words: number, ms: number) => Math.round(words / (Math.max(ms, 1) / 60_000))

/** Two questions after the first reading and two others after the last; with a small bank, fewer. */
export function pickQuestions(p: Paragraph, rng = Math.random): [ChoiceQuestion[], ChoiceQuestion[]] {
  const all = shuffle((p.questions ?? []).filter((q): q is ChoiceQuestion => q.type === 'choice'), rng)
  return [all.slice(0, 2), all.slice(2, 4)]
}

export interface Candidate { unitId: string; paragraph: Paragraph }

/** A short finished paragraph she has not speed-read for the longest time; never-read ones first, at random. */
export function pickParagraph(all: Candidate[], runs: SpeedRun[], rng = Math.random): Candidate | null {
  const last = new Map<string, number>()
  for (const r of runs) last.set(r.paragraphId, Math.max(r.at, last.get(r.paragraphId) ?? 0))
  const fit = all.filter(c => isShort(c.paragraph) && c.paragraph.questions?.some(q => q.type === 'choice'))
  return shuffle(fit, rng).sort((a, b) => (last.get(a.paragraph.id) ?? 0) - (last.get(b.paragraph.id) ?? 0))[0] ?? null
}

/** At least half of the questions right, and no reading too fast to be real. */
export const understood = (right: number, asked: number, wpm: number[]) =>
  (asked === 0 || right * 2 >= asked) && wpm.every(w => w <= TOO_FAST)
