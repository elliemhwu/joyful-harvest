import { describe, expect, it } from 'vitest'
import { daysInARow, praiseLines, studied } from './praise'
import { MAIN_VERSE, VERSES, verseFor } from './verses'

const now = new Date(2026, 11, 22)
const day = (date: string, minutes: number, cards = 0) => ({ date, cards, paragraphs: 0, seconds: minutes * 60 })

describe('praise', () => {
  it('says how long she studied today', () => {
    expect(praiseLines([day('2026-12-22', 31)], now)).toEqual(['你今天太棒了！總共學習了 31 分鐘！'])
    expect(praiseLines([day('2026-12-22', 12)], now)[0]).toContain('12 分鐘')
    expect(praiseLines([day('2026-12-22', 0.5)], now)).toEqual([])
  })
  it('praises ten-minute days in a row, or else any study days in a row', () => {
    const three = ['2026-12-20', '2026-12-21', '2026-12-22']
    expect(praiseLines(three.map(d => day(d, 10)), now)[1]).toBe('你連續 3 天學習了 10 分鐘！一定會進步的！')
    expect(praiseLines(three.map(d => day(d, 2, 5)), now)[1]).toBe('你連續 3 天都有學習！一定會進步的！')
  })
  it('never claims a run with a gap in it', () => {
    expect(daysInARow(['2026-12-19', '2026-12-21', '2026-12-22'], now)).toBe(2)
    expect(daysInARow(['2026-12-21'], now)).toBe(0)
  })
  it('counts five minutes of practice as a study day', () => {
    expect(studied(day('2026-12-22', 5))).toBe(true)
    expect(studied(day('2026-12-22', 4))).toBe(false)
    expect(studied({ date: '2026-12-01', cards: 1, paragraphs: 0 })).toBe(true)
  })
})

describe('verses', () => {
  it('differ between places on one day and change the next day', () => {
    expect(verseFor('home', now)).not.toEqual(verseFor('mock', now))
    expect(verseFor('home', now)).not.toEqual(verseFor('home', new Date(2026, 11, 23)))
    expect(VERSES).not.toContain(MAIN_VERSE)
  })
})
