import { describe, expect, it } from 'vitest'
import { pickParagraph, pickQuestions, understood, wordCount, wordsPerMinute, type SpeedRun } from './speed'
import type { Paragraph } from './types'

const para = (id: string, n = 7): Paragraph => ({
  id, cards: [], sentences: [{ id: 's', text: "Don't panic — it's 1,300 years old.", zh: '' }],
  questions: Array.from({ length: n }, (_, i) => ({ id: `q${i}`, type: 'choice' as const, prompt: '', options: ['a', 'b'], answer: 0 })),
})
const run = (paragraphId: string, at: number): SpeedRun => ({ at, unitId: 'u', paragraphId, words: 90, wpm: [80], ok: true })

describe('speed reading', () => {
  it('counts words, not punctuation, and turns time into words per minute', () => {
    expect(wordCount(para('p'))).toBe(6)
    expect(wordsPerMinute(90, 60_000)).toBe(90)
    expect(wordsPerMinute(90, 45_000)).toBe(120)
  })
  it('asks different questions after the first and last reading', () => {
    const [a, b] = pickQuestions(para('p'))
    expect(new Set([...a, ...b].map(q => q.id)).size).toBe(4)
    expect(pickQuestions(para('p', 2)).map(q => q.length)).toEqual([2, 0])
  })
  it('takes unread paragraphs first, then the one read longest ago, and needs questions', () => {
    const all = ['a', 'b', 'c'].map(id => ({ unitId: 'u', paragraph: para(id) }))
    expect(pickParagraph(all, [run('a', 5), run('b', 3)], 3)?.paragraph.id).toBe('c')
    expect(pickParagraph(all, [run('a', 5), run('b', 3), run('c', 9)], 3)?.paragraph.id).toBe('b')
    expect(pickParagraph([{ unitId: 'u', paragraph: para('x', 0) }], [], 3)).toBeNull()
  })
  it('never picks a paragraph over the length setting, even when nothing else is left', () => {
    const sized = (id: string, sentences: number, words: number) => ({ unitId: 'u', paragraph: { ...para(id),
      sentences: Array.from({ length: sentences }, (_, i) => ({ id: `s${i}`, text: Array(words).fill('word').join(' '), zh: '' })) } })
    const short = sized('short', 5, 18)
    const long = [sized('sentences', 6, 5), sized('words', 5, 19)]
    expect(pickParagraph([...long, short], [run('short', 5)], 3)?.paragraph.id).toBe('short')
    expect(pickParagraph(long, [], 3)).toBeNull()
    expect(pickParagraph([short], [], 2)).toBeNull()
    expect(pickParagraph(long, [], 4)).not.toBeNull()
    expect(pickParagraph([sized('huge', 20, 20)], [], 5)).not.toBeNull()
  })
  it('only counts a reading she understood', () => {
    expect(understood(2, 4, [80, 90, 100])).toBe(true)
    expect(understood(1, 4, [80, 90, 100])).toBe(false)
    expect(understood(4, 4, [80, 900, 100])).toBe(false)
  })
})
