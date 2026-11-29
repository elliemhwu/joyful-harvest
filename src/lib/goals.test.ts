import { describe, expect, it } from 'vitest'
import { goalProgress, goalText, normalizeGoal, type Stats } from './goals'

const stats = (over: Partial<Stats> = {}): Stats => ({
  streak: 0, paragraphsDone: 0, wordsMastered: 0, unitsDone: { textbook: 0, magazine: 0 }, ...over,
})

describe('unit goals count units, not specific ones', () => {
  it('the 1st textbook unit is met by any finished textbook unit', () => {
    const goal = { type: 'unitsComplete', category: 'textbook', count: 1 } as const
    expect(goalProgress(goal, stats()).value).toBe(0)
    expect(goalProgress(goal, stats({ unitsDone: { textbook: 1, magazine: 0 } })).value).toBe(1)
  })

  it('magazine units do not count toward textbook goals, and the other way round', () => {
    const textbook = { type: 'unitsComplete', category: 'textbook', count: 1 } as const
    const magazine = { type: 'unitsComplete', category: 'magazine', count: 1 } as const
    const onlyMagazine = stats({ unitsDone: { textbook: 0, magazine: 3 } })
    expect(goalProgress(textbook, onlyMagazine).value).toBe(0)
    expect(goalProgress(magazine, onlyMagazine).value).toBe(1)
    expect(goalProgress(magazine, stats({ unitsDone: { textbook: 2, magazine: 0 } })).value).toBe(0)
  })

  it('shows partial progress toward the Nth unit', () => {
    const goal = { type: 'unitsComplete', category: 'textbook', count: 3 } as const
    expect(goalProgress(goal, stats({ unitsDone: { textbook: 1, magazine: 0 } }))).toEqual({ value: 1 / 3, label: '1 / 3 課' })
  })

  it('reads the old "this unit finished" goal as the 1st textbook unit', () => {
    const legacy = { type: 'unitComplete', unitId: 'unit-4' } as const
    expect(normalizeGoal(legacy)).toEqual({ type: 'unitsComplete', category: 'textbook', count: 1 })
    expect(goalProgress(legacy, stats({ unitsDone: { textbook: 1, magazine: 0 } })).value).toBe(1)
    expect(goalText(legacy)).toBe('完成第 1 個課文單元')
  })
})

describe('other goals', () => {
  it('caps progress at 1 and the label at the goal', () => {
    expect(goalProgress({ type: 'streak', days: 7 }, stats({ streak: 10 }))).toEqual({ value: 1, label: '7 / 7 天' })
    expect(goalProgress({ type: 'paragraphs', count: 4 }, stats({ paragraphsDone: 1 }))).toEqual({ value: 0.25, label: '1 / 4 段' })
    expect(goalProgress({ type: 'wordsMastered', count: 30 }, stats({ wordsMastered: 15 })).value).toBe(0.5)
  })

  it('describes each goal in Chinese', () => {
    expect(goalText({ type: 'streak', days: 7 })).toBe('連續學習 7 天')
    expect(goalText({ type: 'unitsComplete', category: 'textbook', count: 2 })).toBe('完成第 2 個課文單元')
    expect(goalText({ type: 'unitsComplete', category: 'magazine', count: 1 })).toBe('完成 1 篇課外閱讀')
  })
})
