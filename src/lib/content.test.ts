import { describe, expect, it } from 'vitest'
import { categoryOf, paragraphWords, sortUnits, termSpeech } from './content'
import type { StoredUnit } from './db'
import type { Unit, UnitCategory } from './types'

const unit = (id: string, category?: UnitCategory): StoredUnit =>
  ({ id, data: { id, version: 1, title: id, category, items: [], grammar: [], paragraphs: [] } as Unit } as StoredUnit)

describe('categoryOf', () => {
  it('treats units without a category as textbook', () => {
    expect(categoryOf(unit('u').data)).toBe('textbook')
    expect(categoryOf(unit('m', 'magazine').data)).toBe('magazine')
  })
})

describe('sortUnits', () => {
  it('puts 課文 before 課外閱讀, then orders ids naturally', () => {
    const sorted = sortUnits([unit('mag-1001', 'magazine'), unit('unit-10'), unit('unit-4'), unit('unit-5', 'textbook')])
    expect(sorted.map(u => u.id)).toEqual(['unit-4', 'unit-5', 'unit-10', 'mag-1001'])
  })
})

describe('termSpeech', () => {
  it('reads just the term, without gaps, placeholders or slashes', () => {
    expect(termSpeech('identity')).toBe('identity')
    expect(termSpeech('put … to the test')).toBe('put to the test')
    expect(termSpeech('in terms of…')).toBe('in terms of')
    expect(termSpeech('prey on / upon…')).toBe('prey on or upon')
    expect(termSpeech('take care of sb/sth')).toBe('take care of something')
    expect(termSpeech('ask sb for help')).toBe('ask somebody for help')
  })
})

describe('words to learn for a paragraph', () => {
  const word = (id: string, level: 1 | 2 | 3, official?: boolean) => ({ id, kind: 'word' as const, text: id, zh: id, level, official })
  const unit: Unit = {
    id: 'u', version: 1, title: 'U', items: [word('between', 1), word('experience', 2), word('threaten', 3), word('flea', 1, true)],
    grammar: [{ id: 'g', kind: 'grammar', name: 'g', pattern: '', zh: '' }],
    paragraphs: [{ id: 'p', sentences: [], cards: ['between', 'experience', 'threaten', 'flea', 'g'] }],
  }
  const ids = (level: number, known: string[] = []) => paragraphWords(unit, unit.paragraphs[0], level, new Set(known)).map(i => i.id)
  it('includes words at her level as well as harder ones, and every 考試重點', () => {
    expect(ids(1)).toEqual(['between', 'experience', 'threaten', 'flea'])
    expect(ids(2)).toEqual(['experience', 'threaten', 'flea'])
    expect(ids(4)).toEqual(['flea'])
  })
  it('leaves out words she marked 我會這個', () => {
    expect(ids(2, ['experience'])).toEqual(['threaten', 'flea'])
  })
})
