/**
 * Quizlet-style flashcards with sorting: swipe right "知道了", left "還在學習".
 * A round goes through its cards once; the next round is only the cards still
 * being learned, until none are left. Pure logic, no React or DB.
 */

export type Mark = 'know' | 'learning' | 'skip'

export interface DeckState {
  round: number
  /** Card ids for this round, in order. */
  order: string[]
  index: number
  /** Marks given this round, in order (undo pops the last). */
  history: { id: string; mark: Mark }[]
  /** Cards marked 還在學習 in any earlier round. */
  missedBefore: string[]
}

export function shuffle<T>(list: T[], rng = Math.random): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function initDeck(ids: string[], opts: { shuffle?: boolean; rng?: () => number } = {}): DeckState {
  return { round: 1, order: opts.shuffle ? shuffle(ids, opts.rng) : [...ids], index: 0, history: [], missedBefore: [] }
}

export const currentId = (s: DeckState): string | undefined => s.order[s.index]
export const roundDone = (s: DeckState) => s.index >= s.order.length

/** Sorts the current card ('skip' is auto-play moving on without sorting). */
export function mark(s: DeckState, m: Mark): DeckState {
  const id = currentId(s)
  if (!id) return s
  return { ...s, index: s.index + 1, history: [...s.history, { id, mark: m }] }
}

/** Takes back the last mark of this round and shows that card again. */
export function undo(s: DeckState): DeckState {
  if (!s.history.length) return s
  return { ...s, index: s.index - 1, history: s.history.slice(0, -1) }
}

export const canUndo = (s: DeckState) => s.history.length > 0

export function tally(s: DeckState) {
  const count = (m: Mark) => s.history.filter(h => h.mark === m).length
  return { know: count('know'), learning: count('learning'), skipped: count('skip') }
}

/** Every card known, nothing left to review. */
export const finished = (s: DeckState) => roundDone(s) && s.history.every(h => h.mark === 'know')

/** The next round: cards still being learned (and any auto-play skipped), in the same order. */
export function nextRound(s: DeckState, opts: { shuffle?: boolean; rng?: () => number } = {}): DeckState {
  const again = s.history.filter(h => h.mark !== 'know').map(h => h.id)
  const missed = new Set([...s.missedBefore, ...s.history.filter(h => h.mark === 'learning').map(h => h.id)])
  return {
    round: s.round + 1,
    order: opts.shuffle ? shuffle(again, opts.rng) : again,
    index: 0,
    history: [],
    missedBefore: [...missed],
  }
}

export type Grade = 'good' | 'hard' | 'again'

/**
 * How spaced repetition should schedule each card sorted this round. Known on
 * the first try → good; known after being missed → hard (it goes on the
 * 有點難 pile); still learning → again. Skipped cards are not scheduled.
 */
export function roundGrades(s: DeckState): { id: string; grade: Grade; at: number }[] {
  const missed = new Set(s.missedBefore)
  return s.history.flatMap((h, at) => h.mark === 'skip' ? [] : [{
    id: h.id, at,
    grade: h.mark === 'learning' ? 'again' as const : missed.has(h.id) ? 'hard' as const : 'good' as const,
  }])
}
