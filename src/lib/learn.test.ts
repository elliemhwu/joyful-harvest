import { describe, expect, it } from 'vitest'
import {
  answer, answerVariants, checkWritten, counts, currentCard, finished, initLearn, editDistance, makeChoices,
  nextRound, normalizeAnswer, ROUND_SIZE, roundOver, stageOf, stagesFor, type LearnState,
} from './learn'
import type { GrammarPoint, LexItem, StudyItem } from './types'

const word = (id: string, text: string, zh: string): LexItem => ({ id, kind: 'word', text, zh })
const grammar = (id: string, zh: string): GrammarPoint => ({ id, kind: 'grammar', name: id, pattern: 'S + V', zh })

/** Deterministic rng so shuffles are repeatable. */
function seeded(seed = 1) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

describe('normalizeAnswer', () => {
  it('ignores case, punctuation, curly quotes and extra spaces', () => {
    expect(normalizeAnswer('  Don’t   GIVE up! ')).toBe("don't give up")
  })
  it('drops sb/sth placeholders and ellipses', () => {
    expect(normalizeAnswer('ask sb for sth')).toBe('ask for')
    expect(normalizeAnswer('not only … but also')).toBe('not only but also')
  })
  it('treats hyphens as spaces and drops a leading "to"', () => {
    expect(normalizeAnswer('well-known')).toBe('well known')
    expect(normalizeAnswer('to steal')).toBe('steal')
  })
})

describe('answerVariants', () => {
  it('splits alternatives on slash and semicolon', () => {
    expect(answerVariants('seek / look for; search')).toEqual(['seek', 'look for', 'search'])
  })
  it('accepts a bracketed part both with and without it', () => {
    expect(answerVariants('(be) used to')).toEqual(['be used to', 'used to'])
  })
  it('keeps sb/sth as one placeholder instead of splitting on it', () => {
    expect(answerVariants('take care of sb/sth')).toEqual(['take care of'])
  })
})

describe('checkWritten', () => {
  it('accepts exact answers and any listed alternative', () => {
    expect(checkWritten('Identity', 'identity')).toBe('right')
    expect(checkWritten('look for', 'seek / look for')).toBe('right')
    expect(checkWritten('ask for help', 'ask sb for help')).toBe('right')
  })
  it('counts one typo in a longer word as close', () => {
    expect(checkWritten('identty', 'identity')).toBe('close')
    expect(checkWritten('harvset', 'harvest')).toBe('close')
  })
  it('does not forgive typos in short words', () => {
    expect(checkWritten('rin', 'run')).toBe('wrong')
  })
  it('rejects empty and unrelated answers', () => {
    expect(checkWritten('   ', 'identity')).toBe('wrong')
    expect(checkWritten('banana', 'identity')).toBe('wrong')
  })
})

describe('editDistance', () => {
  it('counts edits', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3)
    expect(editDistance('', 'abc')).toBe(3)
    expect(editDistance('same', 'same')).toBe(0)
  })
  it('counts swapped neighbouring letters as one typo', () => {
    expect(editDistance('harvset', 'harvest')).toBe(1)
  })
})

describe('makeChoices', () => {
  const pool: StudyItem[] = [
    word('a', 'apple', '蘋果'), word('b', 'banana', '香蕉'), word('c', 'cherry', '櫻桃'),
    word('d', 'date', '椰棗'), word('e', 'fruit', '蘋果'), grammar('g', '文法'),
  ]
  it('gives four distinct options including the answer', () => {
    const { options, answer: i } = makeChoices(pool[0], pool, seeded(3))
    expect(options).toHaveLength(4)
    expect(new Set(options).size).toBe(4)
    expect(options[i]).toBe('蘋果')
  })
  it('never offers another item with the same meaning, and prefers the same kind', () => {
    for (let s = 1; s < 20; s++) {
      const { options } = makeChoices(pool[0], pool, seeded(s))
      expect(options.filter(o => o === '蘋果')).toHaveLength(1)
      expect(options).not.toContain('文法')
    }
  })
  it('works with a small pool', () => {
    const { options } = makeChoices(pool[0], pool.slice(0, 2), seeded())
    expect(options.sort()).toEqual(['蘋果', '香蕉'].sort())
  })
})

describe('stagesFor', () => {
  const pool = [word('a', 'apple', '蘋果'), word('b', 'banana', '香蕉'), grammar('g', '文法')]
  it('words are introduced, chosen, then typed', () => {
    expect(stagesFor(pool[0], pool)).toEqual(['intro', 'choice', 'written'])
  })
  it('grammar skips the typed stage', () => {
    expect(stagesFor(pool[2], pool)).toEqual(['intro', 'choice'])
  })
  it('skips multiple choice when there is nothing else to choose from', () => {
    expect(stagesFor(pool[0], [pool[0]])).toEqual(['intro', 'written'])
  })
})

describe('learn rounds', () => {
  const items = Array.from({ length: 9 }, (_, i) => word(`w${i}`, `word${i}`, `字${i}`))

  /** Answers every question right (or wrong for ids in `miss`) until the round ends. */
  function playRound(s: LearnState, miss = new Set<string>()) {
    const learned: string[] = []
    while (!roundOver(s)) {
      const c = currentCard(s)!
      const a = stageOf(c) === 'intro' ? 'seen' : miss.has(c.id) ? 'wrong' : 'right'
      const r = answer(s, a)
      if (r.learned) learned.push(r.learned.id)
      s = r.state
    }
    return { s, learned }
  }

  it('first round takes at most ROUND_SIZE cards', () => {
    const s = initLearn(items, items)
    expect(s.round).toBe(1)
    expect(s.queue).toEqual(items.slice(0, ROUND_SIZE).map(i => i.id))
  })

  it('an intro keeps the card on screen for its first question', () => {
    const s = initLearn(items, items)
    const { state } = answer(s, 'seen')
    expect(currentCard(state)!.id).toBe('w0')
    expect(stageOf(currentCard(state)!)).toBe('choice')
    expect(state.results).toEqual([])
  })

  it('a right answer moves the card on; a wrong one keeps its stage and counts a mistake', () => {
    let s = initLearn(items, items)
    s = answer(s, 'seen').state
    s = answer(s, 'wrong').state
    const w0 = s.cards.find(c => c.id === 'w0')!
    expect(stageOf(w0)).toBe('choice')
    expect(w0.mistakes).toBe(1)
    expect(s.results).toEqual([{ id: 'w0', correct: false }])
    expect(currentCard(s)!.id).toBe('w1')
  })

  it('next round puts cards already under way before new ones', () => {
    let { s } = playRound(initLearn(items, items))
    s = nextRound(s)
    expect(s.round).toBe(2)
    expect(s.queue).toEqual(['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6'])
    // The two cards not yet started wait until a slot frees up.
    expect(s.queue).not.toContain('w7')
  })

  it('finishes once every card has passed every stage, reporting each card once', () => {
    let s = initLearn(items, items)
    const learned: string[] = []
    const miss = new Set(['w2'])
    for (let round = 0; round < 10 && !finished(s); round++) {
      const r = playRound(s, round === 1 ? miss : undefined)
      learned.push(...r.learned)
      s = finished(r.s) ? r.s : nextRound(r.s)
    }
    expect(finished(s)).toBe(true)
    expect(learned.sort()).toEqual(items.map(i => i.id).sort())
    expect(s.cards.find(c => c.id === 'w2')!.mistakes).toBe(1)
    expect(counts(s)).toEqual({ learned: 9, total: 9, learning: 0 })
  })
})
