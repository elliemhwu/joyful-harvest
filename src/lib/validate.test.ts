import { describe, expect, it } from 'vitest'
import type { Unit } from './types'
import { parseLessonJson, validateUnit } from './validate'

const unit = (patch: Partial<Unit>): Unit => ({ id: 'u', version: 1, title: 'U', items: [], grammar: [], paragraphs: [
  { id: 'p1', cards: ['w-shy', 'g-too'], sentences: [{ id: 's1', text: 'He is shy.', zh: '他很害羞。' }] },
], ...patch })

describe('example translations', () => {
  it('asks for 中文 on every example', () => {
    const missing = unit({ items: [{ id: 'w-shy', kind: 'word', text: 'shy', zh: '害羞的', example: 'The shy boy smiled.' }],
      grammar: [{ id: 'g-too', kind: 'grammar', name: 'too … to', pattern: '', zh: '', examples: ['Too hot to eat.', 'Too late to go.'], examplesZh: ['太燙了，不能吃。'] }] })
    expect(validateUnit(missing).map(w => w.message)).toEqual(['例句缺少中文翻譯', '例句和中文翻譯數量不同'])
  })
  it('is happy when every example has its 中文', () => {
    const ok = unit({ items: [{ id: 'w-shy', kind: 'word', text: 'shy', zh: '害羞的', example: 'The shy boy smiled.', exampleZh: '那個害羞的男孩笑了。' }],
      grammar: [{ id: 'g-too', kind: 'grammar', name: 'too … to', pattern: '', zh: '', examples: ['Too hot to eat.'], examplesZh: ['太燙了，不能吃。'] }] })
    expect(validateUnit(ok)).toEqual([])
  })
})

describe('exam questions', () => {
  // Only the warnings about the questions themselves.
  const examWarnings = (u: Unit) => validateUnit(u).filter(w => w.where.startsWith('g-') || w.where === '閱讀測驗')
  const point = (drills: Unit['grammar'][number]['drills']) => unit({ grammar: [{ id: 'g-too', kind: 'grammar', name: 'too … to', pattern: '', zh: '', drills }] })
  it('accepts a drill with a blank and four different options', () => {
    expect(examWarnings(point([{ id: 'd1', prompt: 'It is too hot ___ eat.', options: ['to', 'for', 'and', 'that'], answer: 0 }]))).toEqual([])
  })
  it('flags drills without a blank, the wrong number of options, repeats or a missing answer', () => {
    const warnings = examWarnings(point([
      { id: 'd1', prompt: 'It is too hot to eat.', options: ['to', 'for', 'and', 'that'], answer: 0 },
      { id: 'd2', prompt: 'Too ___ to go.', options: ['late', 'later', 'latest'], answer: 0 },
      { id: 'd3', prompt: 'Too ___ to go.', options: ['late', 'late', 'lately', 'later'], answer: 4 },
    ]))
    expect(warnings.length).toBeGreaterThanOrEqual(4)
  })
  it('checks reading questions too, without needing a blank', () => {
    expect(examWarnings(unit({ reading: [{ id: 'r1', prompt: 'What is the best title?', options: ['A', 'B', 'C', 'D'], answer: 2 }] }))).toEqual([])
    expect(examWarnings(unit({ reading: [{ id: 'r1', prompt: 'Why?', options: ['A', 'B'], answer: 1 }] }))).toHaveLength(1)
  })
})

describe('reading a lesson file', () => {
  const file = JSON.stringify({ units: [{ id: 'u', title: 'Stolen things', zh: '偷' }] })
  it('reads a normal file', () => {
    expect(parseLessonJson(file)).toEqual(JSON.parse(file))
  })
  it('survives line breaks a transfer app put inside strings, and a byte-order mark', () => {
    const broken = '\uFEFF' + file.slice(0, 30) + '\r\n' + file.slice(30, 40) + '\n' + file.slice(40)
    expect(() => JSON.parse(broken)).toThrow()
    expect(parseLessonJson(broken)).toEqual(JSON.parse(file))
  })
  it('still fails on a file that is not JSON', () => {
    expect(() => parseLessonJson('not json')).toThrow()
  })
})
