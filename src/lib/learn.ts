/**
 * Quizlet-style "Learn": every card is met once, then recognised (multiple
 * choice), then recalled (typed). Questions come in short rounds; a miss keeps
 * the card at its stage so it comes back next round. Pure logic, no React or DB.
 */
import type { StudyItem } from './types'

export const ROUND_SIZE = 7

export type Stage = 'intro' | 'choice' | 'written'

export interface LearnCard {
  id: string
  stages: Stage[]
  /** Index into stages; equal to stages.length once the card is learned. */
  step: number
  mistakes: number
}

export interface LearnState {
  cards: LearnCard[]
  /** Card ids still to ask this round, head first. */
  queue: string[]
  round: number
  /** Answers given this round, for the round summary. */
  results: { id: string; correct: boolean }[]
}

export type Answer = 'seen' | 'right' | 'wrong'

// ---------- answers ----------

const PLACEHOLDER = /\b(sb|sth|somebody|someone|something|one's|ones)\b/g

/** Lower-case, unify quotes, drop sb/sth and punctuation, so only real words are compared. */
export function normalizeAnswer(s: string) {
  return s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/sb\/sth/g, 'sth')
    .replace(/…|\.\.\./g, ' ')
    .replace(PLACEHOLDER, ' ')
    .replace(/-/g, ' ')
    .replace(/[^a-z0-9' ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^to /, '')
}

/** Every accepted spelling: "a / b" alternatives, and "(be) used to" with or without the brackets. */
export function answerVariants(text: string): string[] {
  const parts = text.replace(/sb\/sth/gi, 'sth').split(/\s*[;/]\s*/)
  const out = new Set<string>()
  for (const p of parts) {
    for (const v of [p.replace(/[()]/g, ''), p.replace(/\([^)]*\)/g, ' ')]) {
      const n = normalizeAnswer(v)
      if (n) out.add(n)
    }
  }
  return [...out]
}

/** Edit distance where swapping two neighbouring letters ("harvset") counts as one typo. */
export function editDistance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => i || j))
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

/** "close" is one typo in a longer word: counted right, but the correct spelling is shown. */
export function checkWritten(input: string, target: string): 'right' | 'close' | 'wrong' {
  const n = normalizeAnswer(input)
  if (!n) return 'wrong'
  const variants = answerVariants(target)
  if (variants.includes(n)) return 'right'
  if (variants.some(v => v.length >= 5 && editDistance(n, v) <= 1)) return 'close'
  return 'wrong'
}

// ---------- multiple choice ----------

export function shuffle<T>(list: T[], rng = Math.random): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** The right 中文 plus up to 3 others from the pool, same kind first, no duplicate meanings. */
export function makeChoices(item: StudyItem, pool: StudyItem[], rng = Math.random): { options: string[]; answer: number } {
  const seen = new Set([item.zh])
  const others = shuffle(pool.filter(p => p.id !== item.id), rng)
    .sort((a, b) => Number(b.kind === item.kind) - Number(a.kind === item.kind))
    .filter(p => !seen.has(p.zh) && seen.add(p.zh))
    .slice(0, 3)
    .map(p => p.zh)
  const options = shuffle([item.zh, ...others], rng)
  return { options, answer: options.indexOf(item.zh) }
}

/** Grammar has no single typed answer; choice needs at least one other meaning to pick from. */
export function stagesFor(item: StudyItem, pool: StudyItem[]): Stage[] {
  const stages: Stage[] = ['intro']
  if (pool.some(p => p.id !== item.id && p.zh !== item.zh)) stages.push('choice')
  if (item.kind !== 'grammar') stages.push('written')
  return stages
}

// ---------- rounds ----------

export const isLearned = (c: LearnCard) => c.step >= c.stages.length
export const stageOf = (c: LearnCard): Stage | undefined => c.stages[c.step]

export function initLearn(items: StudyItem[], pool: StudyItem[]): LearnState {
  const all = pool.length ? pool : items
  return nextRound({
    cards: items.map(i => ({ id: i.id, stages: stagesFor(i, all), step: 0, mistakes: 0 })),
    queue: [], round: 0, results: [],
  })
}

/** Cards already under way come first, then new ones, up to ROUND_SIZE. */
export function nextRound(s: LearnState): LearnState {
  const open = s.cards.filter(c => !isLearned(c))
  const started = open.filter(c => c.step > 0)
  const fresh = open.filter(c => c.step === 0)
  return { ...s, queue: [...started, ...fresh].slice(0, ROUND_SIZE).map(c => c.id), round: s.round + 1, results: [] }
}

export const currentCard = (s: LearnState) => s.cards.find(c => c.id === s.queue[0])
export const roundOver = (s: LearnState) => s.queue.length === 0
export const finished = (s: LearnState) => s.cards.every(isLearned)

export function counts(s: LearnState) {
  const learned = s.cards.filter(isLearned).length
  return { learned, total: s.cards.length, learning: s.cards.filter(c => c.step > 0 && !isLearned(c)).length }
}

/**
 * Applies an answer to the card at the head of the queue. An intro only moves
 * the card on to its first question; a right or wrong answer ends its turn this
 * round. Returns the card if this answer just finished learning it.
 */
export function answer(s: LearnState, a: Answer): { state: LearnState; learned?: LearnCard } {
  const card = currentCard(s)
  if (!card) return { state: s }
  const stage = stageOf(card)
  const next: LearnCard = a === 'wrong'
    ? { ...card, mistakes: card.mistakes + 1 }
    : { ...card, step: card.step + 1 }
  const cards = s.cards.map(c => c.id === card.id ? next : c)
  const keepTurn = stage === 'intro' && !isLearned(next)
  const state: LearnState = {
    ...s, cards,
    queue: keepTurn ? s.queue : s.queue.slice(1),
    results: stage === 'intro' ? s.results : [...s.results, { id: card.id, correct: a !== 'wrong' }],
  }
  return { state, learned: isLearned(next) ? next : undefined }
}
