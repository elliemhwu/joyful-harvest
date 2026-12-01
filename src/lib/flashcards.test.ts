import { describe, expect, it } from 'vitest'
import {
  canUndo, currentId, finished, initDeck, mark, nextRound, roundDone, roundGrades, shuffle, tally, undo,
  type DeckState, type Mark,
} from './flashcards'

const ids = ['a', 'b', 'c', 'd']
const play = (s: DeckState, marks: Mark[]) => marks.reduce(mark, s)

describe('a round', () => {
  it('goes through the cards in order, one mark each', () => {
    let s = initDeck(ids)
    expect(currentId(s)).toBe('a')
    s = mark(s, 'know')
    expect(currentId(s)).toBe('b')
    s = play(s, ['learning', 'know', 'learning'])
    expect(roundDone(s)).toBe(true)
    expect(currentId(s)).toBeUndefined()
    expect(tally(s)).toEqual({ know: 2, learning: 2, skipped: 0 })
  })

  it('ignores marks after the round is over', () => {
    const s = play(initDeck(['a']), ['know'])
    expect(mark(s, 'learning')).toBe(s)
  })

  it('undo brings back the last card and takes its mark off the count', () => {
    let s = play(initDeck(ids), ['know', 'learning'])
    s = undo(s)
    expect(currentId(s)).toBe('b')
    expect(tally(s)).toEqual({ know: 1, learning: 0, skipped: 0 })
    s = undo(undo(s))
    expect(currentId(s)).toBe('a')
    expect(canUndo(s)).toBe(false)
  })
})

describe('rounds', () => {
  it('the next round is only the cards still being learned, in the same order', () => {
    const s = nextRound(play(initDeck(ids), ['learning', 'know', 'learning', 'know']))
    expect(s.round).toBe(2)
    expect(s.order).toEqual(['a', 'c'])
    expect(tally(s)).toEqual({ know: 0, learning: 0, skipped: 0 })
  })

  it('auto-play skips come back next round too', () => {
    const s = nextRound(play(initDeck(ids), ['skip', 'know', 'know', 'know']))
    expect(s.order).toEqual(['a'])
  })

  it('is finished once a round has every card known', () => {
    let s = play(initDeck(ids), ['know', 'learning', 'know', 'know'])
    expect(finished(s)).toBe(false)
    s = play(nextRound(s), ['know'])
    expect(finished(s)).toBe(true)
  })

  it('can shuffle', () => {
    let seed = 7
    const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const s = initDeck(ids, { shuffle: true, rng })
    expect([...s.order].sort()).toEqual(ids)
    expect(shuffle([1, 2, 3])).toHaveLength(3)
  })
})

describe('scheduling', () => {
  it('first-try know is good, still learning is again, skipped is not scheduled', () => {
    const s = play(initDeck(ids), ['know', 'learning', 'skip', 'know'])
    expect(roundGrades(s).map(g => [g.id, g.grade])).toEqual([['a', 'good'], ['b', 'again'], ['d', 'good']])
  })

  it('known after being missed is hard', () => {
    const r1 = play(initDeck(ids), ['learning', 'know', 'know', 'know'])
    const r2 = play(nextRound(r1), ['know'])
    expect(roundGrades(r2)).toEqual([{ id: 'a', grade: 'hard', at: 0 }])
  })

  it('remembers misses across several rounds', () => {
    let s = play(initDeck(['a']), ['learning'])
    s = play(nextRound(s), ['learning'])
    s = play(nextRound(s), ['know'])
    expect(roundGrades(s)[0].grade).toBe('hard')
  })
})
