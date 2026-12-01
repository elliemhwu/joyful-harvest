import { describe, expect, it } from 'vitest'
import {
  inflections, letterHint, MIXED_KINDS, makeQuestion, mixedQuiz, norm, orderQuestion, parseForms, phraseAlts,
  phraseCloze, quizPool, spelledRight, vocabQuiz, wordCloze, type Src,
} from './quiz'
import type { LexItem, Unit } from './types'

const word = (text: string, zh: string, extra: Partial<LexItem> = {}): LexItem =>
  ({ id: `w-${text}`, kind: 'word', text, zh, pos: 'n.', official: true, ...extra })
const phrase = (text: string, zh: string, example: string, extra: Partial<LexItem> = {}): LexItem =>
  ({ id: `p-${text}`, kind: 'phrase', text, zh, example, official: true, ...extra })
const src = (item: LexItem): Src => ({ item, unitId: 'u1' })
const blanks = (parts: { text: string; blank?: boolean }[] | null) => parts?.filter(p => p.blank).map(p => p.text)
let seed = 1
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

describe('phrase notation', () => {
  it('reads both ways of saying a phrase', () => {
    expect(phraseAlts('compared with / to…')).toEqual([['compared', 'with', '…'], ['compared', 'to', '…']])
    expect(phraseAlts('against the / a backdrop of…')).toEqual([['against', 'the', 'backdrop', 'of', '…'], ['against', 'a', 'backdrop', 'of', '…']])
    expect(phraseAlts('throw away… / throw… away')).toEqual([['throw', 'away', '…'], ['throw', '…', 'away']])
    expect(phraseAlts('chances are + (that) 子句')).toEqual([['chances', 'are', '+']])
  })
  it('hints the first and last letter of each word and keeps placeholders', () => {
    expect(letterHint('mistake A for B')).toBe('m_____e A f_r B')
    expect(letterHint('seed')).toBe('s__d')
    expect(letterHint('go on')).toBe('go on')
  })
  it('accepts a spelling with or without sb/sth, in any case, and nothing else', () => {
    const item = phrase('take care of sb/sth', '照顧', '')
    expect(spelledRight('take care of', item)).toBe(true)
    expect(spelledRight(' Take Care of sb/sth ', item)).toBe(true)
    expect(spelledRight('take care', item)).toBe(false)
    expect(spelledRight('compared to', phrase('compared with / to…', '與…相比', ''))).toBe(true)
    expect(spelledRight('Seed.', word('seed', '種子'))).toBe(true)
  })
})

describe('word forms', () => {
  it('knows -s, -ed, -ing, y → ied, doubled consonants and common irregular verbs', () => {
    expect(inflections('emphasize')).toContain('emphasized')
    expect(inflections('identify')).toContain('identified')
    expect(inflections('tap')).toContain('tapping')
    expect(inflections('make')).toContain('made')
    expect(inflections('be')).toContain('was')
    expect(inflections('a')).toEqual(new Set(['a']))
  })
  it('reads forms as past tenses or a plural', () => {
    expect(parseForms(word('steal', '偷', { pos: 'v.', forms: 'stole, stolen' }))).toEqual({ base: 'steal', labels: ['過去式', '過去分詞'], answers: ['stole', 'stolen'] })
    expect(parseForms(word('identity', '身分', { forms: 'pl. identities' }))).toEqual({ base: 'identity', labels: ['複數'], answers: ['identities'] })
    expect(parseForms(phrase('hold back', '阻礙', '', { forms: 'held, held' }))?.base).toBe('hold')
    expect(parseForms(word('seed', '種子'))).toBeNull()
  })
})

describe('blanks in example sentences', () => {
  it('blanks the word as it appears', () => {
    const c = wordCloze(word('emphasize', '強調', { example: 'The teacher emphasized the rules.' }))
    expect(c?.answer).toBe('emphasized')
    expect(c?.parts.map(p => p.blank ? '_' : p.text).join('')).toBe('The teacher _ the rules.')
  })
  it('blanks every word of a phrase, even when split up or changed', () => {
    expect(blanks(phraseCloze(phrase('take … into consideration', '考慮到…', 'Take the weather into consideration.')))).toEqual(['Take', 'into', 'consideration'])
    expect(blanks(phraseCloze(phrase('throw away… / throw… away', '丟掉', 'Emma threw away several boxes.', { forms: 'threw, thrown' })))).toEqual(['threw', 'away'])
    expect(blanks(phraseCloze(phrase('be met with…', '遭到…', 'The plan was met with great anger.')))).toEqual(['was', 'met', 'with'])
    // The first "a" belongs to "a new school", not the phrase.
    expect(blanks(phraseCloze(phrase('a change for the better', '好轉', 'Moving to a new school was a change for the better.'))))
      .toEqual(['a', 'change', 'for', 'the', 'better'])
    expect(phraseCloze(phrase('give up', '放棄', 'She never stops.'))).toBeNull()
  })
})

const words = ['seed:種子', 'harvest:收成', 'garden:花園', 'water:水', 'flower:花', 'root:根', 'leaf:葉子', 'soil:土壤']
  .map(s => s.split(':')).map(([t, z]) => word(t, z, { example: `I like the ${t} here.` }))
const phrases = [
  phrase('take care of sb/sth', '照顧', 'She takes care of her brother.'),
  phrase('give up', '放棄', 'Never give up on your dream.', { forms: 'gave, given' }),
  phrase('in search of…', '尋找', 'Birds flew south in search of food.'),
  phrase('look forward to…', '期待', 'I look forward to the trip.'),
]
const unit: Unit = {
  id: 'u1', version: 1, title: 'Garden', items: [...words, ...phrases, word('France', '法國'), word('seed', '種子（重複）')], grammar: [],
  paragraphs: [{ id: 'p1', cards: [], sentences: ['One.', 'Two.', 'Three.', 'Four.'].map((text, i) => ({ id: `s${i}`, text, zh: '' })) }],
}
const pool = quizPool([{ id: 'u1', data: unit }], { words: true, phrases: true })

describe('building quizzes', () => {
  it('uses official words and phrases once each, leaving out names', () => {
    expect(pool.map(s => s.item.text)).not.toContain('France')
    expect(pool.filter(s => s.item.text === 'seed')).toHaveLength(1)
    expect(quizPool([{ id: 'u1', data: unit }], { words: false, phrases: true })).toHaveLength(4)
  })
  it('gives four different options with the right one among them', () => {
    for (const kind of ['enzh', 'zhen'] as const) {
      const q = makeQuestion(kind, src(words[0]), pool, rng)!
      expect(q.kind === kind && new Set(q.options).size).toBe(4)
      if (q.kind === 'enzh') expect(q.options[q.answer]).toBe('種子')
      if (q.kind === 'zhen') expect(q.options[q.answer]).toBe('seed')
    }
    const q = makeQuestion('phrase', src(phrases[0]), pool, rng)!
    expect(q.kind === 'phrase' && q.options[q.answer]).toBe('take care of sb/sth')
  })
  it('單字抽考 asks up to n questions of the chosen type', () => {
    expect(vocabQuiz(pool, pool, 'spell', 5, rng).map(q => q.kind)).toEqual(Array(5).fill('spell'))
    expect(vocabQuiz(pool, pool, 'enzh', 100, rng)).toHaveLength(pool.length)
    const mixed = Array.from({ length: 10 }, () => vocabQuiz(pool, pool, 'mix', 12)).flat()
    expect(new Set(mixed.map(q => q.kind))).toEqual(new Set(['spell', 'enzh', 'zhen']))
  })
  it('段落排序 never starts in order', () => {
    for (let i = 0; i < 20; i++) {
      const q = orderQuestion({ id: 'p1', unitId: 'u1', title: 'Garden', sentences: ['1', '2', '3', '4', '5', '6'] }, rng)!
      expect(q.kind === 'order' && q.sentences).toHaveLength(5)
      expect(q.kind === 'order' && q.shuffled.every((v, j) => v === j)).toBe(false)
    }
  })
  it('綜合測驗 fills n questions, sections in order, no item twice', () => {
    // Letters only, so they read as words: wordab, wordac, …
    const tag = (i: number) => String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26))
    const many = Array.from({ length: 60 }, (_, i) => src(word(`word${tag(i)}`, `字${i}`, { example: `The word${tag(i)} is here.`, pos: 'v.', forms: i < 10 ? `w${tag(i)}ed, w${tag(i)}en` : undefined })))
    const ps = Array.from({ length: 12 }, (_, i) => src(phrase(`go ${tag(i)}`, `繼續${i}`, `They go ${tag(i)} now.`)))
    // Two paragraphs of the same unit: both can be asked.
    const paragraphs = [{ id: 'p1', unitId: 'u1', title: 'A', sentences: ['1', '2', '3', '4'] }, { id: 'p2', unitId: 'u1', title: 'A', sentences: ['1', '2', '3'] }]
    for (const n of [15, 25, 35]) {
      const qs = mixedQuiz([...many, ...ps], [...many, ...ps], paragraphs, n, rng)
      expect(qs).toHaveLength(n)
      const order = MIXED_KINDS
      const at = qs.map(q => order.indexOf(q.kind))
      expect(at).toEqual([...at].sort((a, b) => a - b))
      expect(new Set(qs.map(q => q.kind))).toEqual(new Set(order))
      expect(qs.filter(q => q.kind === 'order')).toHaveLength(n === 15 ? 1 : 2)
      const ids = qs.flatMap(q => q.kind === 'order' ? [] : [q.src.item.id])
      expect(new Set(ids).size).toBe(ids.length)
    }
  })
  it('例句挖空 offers four words in the same form as the answer', () => {
    const past = [['emphasize', '強調', 'The teacher emphasized the rules.'], ['steal', '偷', 'Someone stole my bike.'],
      ['identify', '辨認', 'She identified the bird.'], ['visit', '拜訪', 'We visited Grandma.'], ['plant', '種植', 'I plant trees.']]
      .map(([t, z, e]) => src(word(t, z, { example: e, pos: 'v.', forms: t === 'steal' ? 'stole, stolen' : undefined })))
    const q = makeQuestion('cloze', past[0], [...past, ...pool], rng)!
    expect(q.kind).toBe('cloze')
    if (q.kind !== 'cloze') return
    expect(q.options[q.answer]).toBe('emphasized')
    expect(new Set(q.options)).toEqual(new Set(['emphasized', 'stole', 'identified', 'visited']))
  })
  it('綜合測驗 on a small range asks what it can', () => {
    const qs = mixedQuiz(pool, pool, [], 35, rng)
    expect(qs.length).toBe(pool.length)
    expect(qs.some(q => q.kind === 'order')).toBe(false)
  })
  it('compares answers loosely', () => {
    expect(norm('  Stole. ')).toBe('stole')
    expect(norm('Don’t')).toBe("don't")
  })
})
