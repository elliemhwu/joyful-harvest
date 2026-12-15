import { describe, expect, it } from 'vitest'
import { answerText, buildPaper, challengePaper, dailyWordPool, drillPool, LENGTHS, pickDaily, PLANS, readingPaper, type Section } from './practice'
import type { ExamQuestion, GrammarPoint, LexItem, Unit } from './types'

/** A small deterministic random source, so papers are the same every run. */
function seeded(seed: number) {
  return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
}

const WORDS = ['garden', 'river', 'mountain', 'forest', 'harvest', 'meadow', 'orchard', 'valley', 'island', 'desert',
  'village', 'harbor', 'bridge', 'castle', 'temple', 'market', 'canyon', 'glacier', 'prairie', 'lagoon']
const PHRASES = ['take care of', 'look forward to', 'make up for', 'come up with']

function drills(point: string): ExamQuestion[] {
  return [1, 2, 3].map(i => ({ id: `${point}-d${i}`, prompt: `Drill ${i} for ${point}: She ___ it.`, options: ['a', 'b', 'c', 'd'], answer: i % 4 }))
}

function makeUnit(id: string, offset: number, withReading: boolean): Unit {
  const words: LexItem[] = WORDS.map((w, i) => ({ id: `${id}-w${i}`, kind: 'word', text: w, pos: 'n.', zh: `字${i + offset}`, official: true }))
  const phrases: LexItem[] = PHRASES.map((p, i) => ({ id: `${id}-p${i}`, kind: 'phrase', text: p, zh: `片語${i}`, official: true }))
  const grammar: GrammarPoint[] = ['g1', 'g2', 'g3', 'g4'].map(g => ({ id: g, kind: 'grammar', name: g, pattern: g, zh: g, drills: drills(g) }))
  const sentence = (w: LexItem, k: number) => ({
    id: `${id}-s${k}`, text: `In sentence ${k} of ${id}, the ${w.text} stood out clearly to everyone there.`, zh: `第${k}句`,
    marks: [{ text: w.text, ref: w.id }],
  })
  return {
    id, version: 1, title: `Unit ${id}`, category: 'textbook', items: [...words, ...phrases], grammar,
    paragraphs: [0, 1, 2, 3].map(p => ({ id: `${id}-p${p}`, cards: [], sentences: words.slice(p * 5, p * 5 + 5).map((w, j) => sentence(w, p * 5 + j)) })),
    reading: withReading ? [1, 2, 3, 4, 5].map(i => ({ id: `${id}-r${i}`, prompt: `Question ${i}?`, options: ['A1', 'B1', 'C1', 'D1'], answer: i % 4 })) : undefined,
  }
}

const units = [makeUnit('u1', 0, true), makeUnit('u2', 100, false)].map(data => ({ id: data.id, data }))

describe('daily picks', () => {
  it('takes lower tiers first and keeps each group under its limit', () => {
    const cands = [
      ...[1, 2, 3].map(v => ({ value: v, tier: 0, group: 'a' })),
      ...[4, 5].map(v => ({ value: v, tier: 1, group: 'b' })),
      ...[6, 7, 8].map(v => ({ value: v, tier: 2, group: 'c' })),
    ]
    const picked = pickDaily(cands, 5, seeded(1), 2)
    expect(picked).toHaveLength(5)
    expect(picked.slice(0, 2).every(v => v <= 3)).toBe(true)
    expect(picked.slice(2, 4).sort()).toEqual([4, 5])
    expect(picked.filter(v => v <= 3)).toHaveLength(2)
  })
  it('uses each word once across units, without names', () => {
    const named = { ...units[0].data, items: [...units[0].data.items, { id: 'n', kind: 'word' as const, text: 'France', zh: '法國', official: true }] }
    const pool = dailyWordPool([{ id: 'u1', data: named }, units[1]], 3)
    expect(pool.map(c => c.item.text)).not.toContain('France')
    expect(pool).toHaveLength(WORDS.length + PHRASES.length)
  })
  it('lists every drill with its grammar point', () => {
    const pool = drillPool(units)
    expect(pool).toHaveLength(2 * 4 * 3)
    expect(pool.every(d => d.drill.id.startsWith(d.point.id))).toBe(true)
  })
})

describe('模擬小考', () => {
  const papers = LENGTHS.map(m => [m, buildPaper(units, m, seeded(m))] as [number, Section[]])
  const all = (paper: Section[]) => paper.flatMap(s => s.questions)

  it('numbers the questions 1, 2, 3… across the paper', () => {
    for (const [, paper] of papers) expect(all(paper).map(q => q.n)).toEqual(all(paper).map((_, i) => i + 1))
  })
  it('follows the plan for its length', () => {
    for (const [m, paper] of papers) {
      const count = (k: string) => paper.filter(s => s.kind === k).reduce((n, s) => n + s.questions.length, 0)
      expect(count('vocab')).toBe(PLANS[m].vocab)
      expect(count('grammar')).toBe(PLANS[m].grammar)
      expect(count('reading')).toBe(PLANS[m].reading)
      expect(count('cloze')).toBeGreaterThan(0)
      expect(count('structure')).toBeGreaterThan(0)
    }
  })
  it('gives every question an answer among its options', () => {
    for (const [, paper] of papers) for (const s of paper) for (const q of s.questions) {
      const options = q.options ?? s.options ?? []
      expect(q.answer).toBeGreaterThanOrEqual(0)
      expect(q.answer).toBeLessThan(options.length)
      expect(answerText(s, q)).toBeTruthy()
    }
  })
  it('asks one drill per grammar point while there are enough points', () => {
    const grammar = papers[0][1].find(s => s.kind === 'grammar')!
    const points = grammar.questions.map(q => `${q.drill!.unitId}:${q.drill!.grammarId}`)
    expect(new Set(points).size).toBe(points.length)
  })
  it('puts every numbered blank of a passage in the questions', () => {
    for (const [, paper] of papers) for (const s of paper.filter(s => s.passage)) {
      const blanks = s.passage!.flatMap(g => ('blank' in g ? [g.blank] : []))
      if (s.kind === 'reading') continue
      expect(new Set(blanks)).toEqual(new Set(s.questions.map(q => q.n)))
    }
  })
  it('shares one answer list in 文意選填, with no answer used twice', () => {
    const fill = papers[2][1].find(s => s.kind === 'fill')!
    expect(fill).toBeDefined()
    const answers = fill.questions.map(q => q.answer)
    expect(new Set(answers).size).toBe(answers.length)
    expect(fill.options!.length).toBeGreaterThanOrEqual(answers.length)
  })
})

describe('閱讀練習', () => {
  it('turns an article and its questions into a one-section paper', () => {
    const [s] = readingPaper(units[0].data, seeded(3))
    expect(s.kind).toBe('reading')
    expect(s.questions.map(q => q.n)).toEqual([1, 2, 3, 4, 5])
    expect(s.passage!.filter(g => 'br' in g)).toHaveLength(3)
    for (const q of s.questions) expect(answerText(s, q)).toMatch(/^[ABCD]1$/)
  })
})

describe('直接挑戰', () => {
  it('asks one drill per grammar point, then the reading, numbered across both', () => {
    const paper = challengePaper(units[0].data, seeded(5))
    expect(paper.map(s => s.kind)).toEqual(['grammar', 'reading'])
    const [grammar, reading] = paper
    expect(new Set(grammar.questions.map(q => q.drill!.grammarId)).size).toBe(4)
    expect([...grammar.questions, ...reading.questions].map(q => q.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
  })
  it('leaves out the reading when the unit has no questions for it', () => {
    expect(challengePaper(units[1].data, seeded(5)).map(s => s.kind)).toEqual(['grammar'])
  })
})
