import type { StoredUnit } from './db'
import { CATEGORIES, type Paragraph, type StudyItem, type Unit, type UnitCategory } from './types'

export function itemMap(unit: Unit): Map<string, StudyItem> {
  return new Map<string, StudyItem>([
    ...unit.items.map(i => [i.id, i] as const),
    ...unit.grammar.map(g => [g.id, g] as const),
  ])
}

export function itemTitle(item: StudyItem) {
  return item.kind === 'grammar' ? item.name : item.text
}

/**
 * What to read aloud for a word or phrase, like Quizlet: just the term, with
 * "…" gaps dropped, sb/sth read as words, and "a / b" read as "a or b".
 */
export function termSpeech(text: string) {
  return text
    .replace(/sb\/sth/gi, 'something')
    .replace(/\bsb\b/gi, 'somebody')
    .replace(/\bsth\b/gi, 'something')
    .replace(/…|\.\.\./g, ' ')
    .replace(/\s*\/\s*/g, ' or ')
    .replace(/[()]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function kindLabel(item: StudyItem) {
  return item.kind === 'grammar' ? '文法 grammar' : item.kind === 'phrase' ? '片語 phrase' : '單字 word'
}

/**
 * Whether a mark is highlighted for this student. Grammar and textbook
 * highlights always show; other words only above her level. Everything stays
 * tappable either way.
 */
export function itemMeta(item: StudyItem) {
  if (item.kind === 'grammar') return ''
  return [item.pos, item.level && `Level ${item.level}`].filter(Boolean).join(' · ')
}

export function isHighlighted(item: StudyItem, level: number, known: Set<string>) {
  if (known.has(item.id)) return false
  if (item.kind === 'grammar' || item.official) return true
  return (item.level ?? 6) > level
}

/** Each paragraph keeps a bank of questions; a session asks this many, picked at random. */
export const QUIZ_SIZE = 3

export function pickQuiz<T>(bank: T[], size = QUIZ_SIZE): T[] {
  const a = [...bank]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a.slice(0, size)
}

export const categoryOf = (unit: Unit): UnitCategory => unit.category ?? 'textbook'

/** "Paragraph 2" or, for an article over several days, "10.13 · Paragraph 2". */
export function paragraphName(p: Paragraph, index: number) {
  return p.label ? `${p.label} · Paragraph ${index + 1}` : `Paragraph ${index + 1}`
}

/** 課文 before 課外閱讀, then by unit id. */
export const isChallenge = (u: Unit) => u.flow === 'challenge'

/** 課文 then 課外閱讀; within each, units to learn before 挑戰 units, then by id. */
export function sortUnits(units: StoredUnit[]) {
  const rank = (u: StoredUnit) => Object.keys(CATEGORIES).indexOf(categoryOf(u.data)) * 2 + Number(isChallenge(u.data))
  return [...units].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id, undefined, { numeric: true }))
}

export const LEVELS: Record<number, string> = {
  1: '國小基礎',
  2: '國小高年級',
  3: '國中',
  4: '國中進階',
  5: '高中',
  6: '高中進階',
}

/** Items and grammar the textbook marks official, for exam review. */
export function officialItems(unit: Unit) {
  return [...unit.items, ...unit.grammar].filter(i => i.official)
}
