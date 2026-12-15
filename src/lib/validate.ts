import type { ExamQuestion, Unit } from './types'

export interface Warning { where: string; message: string }

/** Questions to write per paragraph; a session asks a random 3 of them. */
export const QUESTION_BANK = 10

/** Problems that would show up wrong on the student's phone. */
export function validateUnit(unit: Unit): Warning[] {
  const out: Warning[] = []
  const ids = new Map<string, number>()
  for (const i of [...unit.items, ...unit.grammar]) ids.set(i.id, (ids.get(i.id) ?? 0) + 1)
  for (const [id, n] of ids) if (n > 1) out.push({ where: id, message: `重複的 id（${n} 次）` })

  const used = new Set<string>()
  unit.paragraphs.forEach((p, pi) => {
    const where = `Paragraph ${pi + 1}`
    p.sentences.forEach((s, si) => {
      for (const m of s.marks ?? []) {
        used.add(m.ref)
        if (!ids.has(m.ref)) out.push({ where: `${where}, sentence ${si + 1}`, message: `標記「${m.text}」指向不存在的項目 ${m.ref}` })
        if (!s.text.includes(m.text)) out.push({ where: `${where}, sentence ${si + 1}`, message: `句子裡找不到「${m.text}」` })
      }
      if (!s.zh.trim()) out.push({ where: `${where}, sentence ${si + 1}`, message: '缺少中文翻譯' })
    })
    for (const c of p.cards) if (!ids.has(c)) out.push({ where, message: `卡片 ${c} 不存在` })
    const asked = p.questions?.length ?? 0
    if (asked > 0 && asked < QUESTION_BANK) {
      out.push({ where, message: `只有 ${asked} 題；建議 ${QUESTION_BANK} 題，每次隨機考 3 題` })
    }
    for (const q of p.questions ?? []) {
      if (q.type === 'choice' && (q.answer < 0 || q.answer >= q.options.length)) {
        out.push({ where, message: `題目「${q.prompt}」的答案不在選項裡` })
      }
      if (q.type === 'order' && q.chunks.length < 2) out.push({ where, message: `排序題「${q.prompt}」至少要 2 個詞塊` })
    }
  })

  for (const i of unit.items) {
    if (i.example?.trim() && !i.exampleZh?.trim()) out.push({ where: i.id, message: '例句缺少中文翻譯' })
  }
  for (const g of unit.grammar) {
    const n = (g.examples ?? []).filter(e => e.trim()).length
    if (n && (g.examplesZh ?? []).filter(e => e.trim()).length !== n) out.push({ where: g.id, message: '例句和中文翻譯數量不同' })
  }

  const exam = (where: string, q: ExamQuestion, blank: boolean) => {
    if (q.options.length !== 4) out.push({ where, message: `「${q.prompt}」要有 4 個選項` })
    if (q.answer < 0 || q.answer >= q.options.length) out.push({ where, message: `「${q.prompt}」的答案不在選項裡` })
    if (new Set(q.options.map(o => o.trim())).size !== q.options.length) out.push({ where, message: `「${q.prompt}」有重複的選項` })
    if (blank && !q.prompt.includes('___')) out.push({ where, message: `「${q.prompt}」沒有空格 ___` })
  }
  for (const g of unit.grammar) for (const q of g.drills ?? []) exam(g.id, q, true)
  for (const q of unit.reading ?? []) exam('閱讀測驗', q, false)

  const inCards = new Set(unit.paragraphs.flatMap(p => p.cards))
  for (const i of [...unit.items, ...unit.grammar]) {
    if (!used.has(i.id) && !inCards.has(i.id)) out.push({ where: i.id, message: '沒有出現在任何段落或卡片中' })
  }
  return out
}

/**
 * Parses a lesson file. Some ways of sending a file to a phone break very long lines by
 * inserting line breaks (e.g. every 2048 characters), even inside a string, which JSON
 * rejects. Valid JSON never needs a raw control character, so if the first try fails,
 * strip them (and a byte-order mark) and try again.
 */
export function parseLessonJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch (e) {
    // oxlint-disable-next-line no-control-regex
    const cleaned = text.replace(/^\uFEFF/, '').replace(/[\u0000-\u001F]/g, '')
    if (cleaned === text) throw e
    return JSON.parse(cleaned)
  }
}
