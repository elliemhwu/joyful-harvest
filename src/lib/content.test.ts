import { describe, expect, it } from 'vitest'
import { categoryOf, sortUnits, termSpeech } from './content'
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
