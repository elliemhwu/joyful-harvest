import { describe, expect, it } from 'vitest'
import type { Unit } from './types'
import { validateUnit } from './validate'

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
