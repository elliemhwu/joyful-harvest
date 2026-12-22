import { isHardFor } from './content'
import { isName, makeQuestion, quizPool, shuffle, type Line, type Part, type Src } from './quiz'
import type { ExamQuestion, GrammarPoint, Unit } from './types'

type Rng = () => number
type UnitLike = { id: string; data: Unit }

// ---------- 每日單字 / 每日文法 ----------

/**
 * Picks n from the candidates: lower tier first (e.g. due or missed before), random within a tier.
 * `group` keeps any one group (a grammar point) to at most `perGroup` picks.
 */
export function pickDaily<T>(cands: { value: T; tier: number; group?: string }[], n: number,
  rng: Rng = Math.random, perGroup = Infinity): T[] {
  const ranked = shuffle(cands, rng).sort((a, b) => a.tier - b.tier)
  const used = new Map<string, number>()
  const out: T[] = []
  for (const c of ranked) {
    if (out.length >= n) break
    if (c.group !== undefined) {
      const k = used.get(c.group) ?? 0
      if (k >= perGroup) continue
      used.set(c.group, k + 1)
    }
    out.push(c.value)
  }
  return out
}

/** Words and phrases worth a daily card: the textbook's official ones and anything from her level up. Names left out. */
export function dailyWordPool(units: UnitLike[], level: number) {
  const seen = new Set<string>()
  return units.flatMap(u => u.data.items
    .filter(i => !isName(i) && (i.official || isHardFor(i, level)))
    .map(item => ({ item, unitId: u.id })))
    .filter(c => { const k = `${c.item.kind}:${c.item.text.toLowerCase()}`; return !seen.has(k) && !!seen.add(k) })
}

export interface DrillRef { unitId: string; point: GrammarPoint; drill: ExamQuestion }

export const drillKey = (r: { unitId: string; drill: { id: string } }) => `${r.unitId}:${r.drill.id}`

/** Every grammar drill in the units, with its point. */
export function drillPool(units: UnitLike[]): DrillRef[] {
  return units.flatMap(u => u.data.grammar.flatMap(point => (point.drills ?? []).map(drill => ({ unitId: u.id, point, drill }))))
}

// ---------- 模擬小考 ----------

/** A piece of a passage: text, a numbered blank, or a paragraph break. */
export type Seg = { text: string } | { blank: number } | { br: true }

export interface PaperQ {
  /** The number printed on the paper (continues across sections). */
  n: number
  /** Its own sentence: plain text with ___ (grammar, reading) or parts with a blank (vocab). */
  prompt?: string
  parts?: Part[]
  /** Its own options; sections with shared options leave this out. */
  options?: string[]
  /** 中文 for each option, shown after handing in. */
  glosses?: string[]
  answer: number
  explain?: string
  zh?: string
  /** What it tests, so a miss can go to 生難字 or the grammar record. */
  item?: { unitId: string; itemId: string }
  drill?: { unitId: string; grammarId: string; drillId: string }
}

export type SectionKind = 'vocab' | 'grammar' | 'cloze' | 'fill' | 'structure' | 'reading'

export const SECTION_TITLES: Record<SectionKind, string> = {
  vocab: '字彙題', grammar: '文法選擇', cloze: '綜合測驗', fill: '文意選填', structure: '篇章結構', reading: '閱讀測驗',
}

export interface Section {
  kind: SectionKind
  title: string
  /** Where the passage comes from, e.g. the unit title. */
  source?: string
  passage?: Seg[]
  /** Options shared by every question (文意選填, 篇章結構). */
  options?: string[]
  questions: PaperQ[]
}

/** Questions per section for each length, roughly the 段考's mix (42 questions in 40 minutes). */
export const PLANS: Record<number, Partial<Record<SectionKind, number>>> = {
  20: { vocab: 4, grammar: 4, cloze: 5, structure: 3, reading: 4 },
  30: { vocab: 5, grammar: 6, cloze: 5, fill: 6, structure: 3, reading: 4 },
  40: { vocab: 6, grammar: 8, cloze: 10, fill: 10, structure: 4, reading: 4 },
}
export const LENGTHS = [20, 30, 40] as const

interface Block { unitId: string; title: string; sentences: Line[]; paragraphStarts: Set<number>; marks: Map<number, string[]> }

/** Runs of consecutive paragraphs of a unit, as passages, with the item ids marked in each sentence. */
function blocks(units: UnitLike[], minSentences: number, maxSentences: number): Block[] {
  const out: Block[] = []
  for (const u of units) {
    const ps = u.data.paragraphs
    for (let start = 0; start < ps.length; start++) {
      const b: Block = { unitId: u.id, title: u.data.title, sentences: [], paragraphStarts: new Set(), marks: new Map() }
      for (let i = start; i < ps.length && b.sentences.length < minSentences; i++) {
        b.paragraphStarts.add(b.sentences.length)
        for (const s of ps[i].sentences) {
          if (b.sentences.length >= maxSentences) break
          b.marks.set(b.sentences.length, (s.marks ?? []).map(m => m.ref))
          b.sentences.push({ text: s.text, zh: s.zh })
        }
      }
      if (b.sentences.length >= minSentences) out.push(b)
    }
  }
  return out
}

/** For each sentence of a block, the vocab questions that blank a word or phrase in that very sentence. */
function blankable(block: Block, unit: Unit, optionPool: Src[], rng: Rng, kinds: ('word' | 'phrase')[]) {
  const items = new Map(unit.items.map(i => [i.id, i]))
  return block.sentences.map((line, si) => {
    const found = []
    for (const ref of block.marks.get(si) ?? []) {
      const item = items.get(ref)
      if (!item || isName(item) || !kinds.includes(item.kind)) continue
      if (!item.official && (item.level ?? 3) < 3) continue
      const src: Src = { item, unitId: block.unitId, sentence: line }
      const q = makeQuestion(item.kind === 'word' ? 'cloze' : 'phrase', src, optionPool, rng)
      // Only blanks cut from this sentence (not the item's own example).
      if (q && 'parts' in q && q.parts.map(p => p.text).join('') === line.text) found.push({ src, q })
    }
    return shuffle(found, rng)[0] ?? null
  })
}

/** Picks n sentences that have a blank, spread over the passage, keeping their order. */
function spread<T>(slots: (T | null)[], n: number, rng: Rng) {
  const idx = slots.map((s, i) => (s ? i : -1)).filter(i => i >= 0)
  return new Set(shuffle(idx, rng).slice(0, n))
}

function passageSegs(block: Block, blanks: Map<number, { parts: Part[]; n: number }>): Seg[] {
  const segs: Seg[] = []
  block.sentences.forEach((line, i) => {
    if (i > 0) segs.push(block.paragraphStarts.has(i) ? { br: true } : { text: ' ' })
    const b = blanks.get(i)
    if (!b) { segs.push({ text: line.text }); return }
    // A phrase can blank a few words apart ("took … back"): each piece shows the same number.
    let prevBlank = false
    for (const p of b.parts) {
      if (p.blank) { if (!prevBlank) segs.push({ blank: b.n }); prevBlank = true }
      else if (/^\s+$/.test(p.text) && prevBlank) continue
      else { segs.push({ text: p.text }); prevBlank = false }
    }
  })
  return segs
}

export function buildPaper(units: UnitLike[], minutes: number, rng: Rng = Math.random, allUnits: UnitLike[] = units): Section[] {
  const plan = PLANS[minutes] ?? PLANS[20]
  const byId = new Map(units.map(u => [u.id, u.data]))
  // Wrong options come from every unit she has, so small ranges still get four.
  const optionPool = quizPool(allUnits, { words: true, phrases: true })
  const pool = quizPool(units, { words: true, phrases: true })
  const usedItems = new Set<string>()
  const sections: Section[] = []
  let n = 1

  // 字彙題
  if (plan.vocab) {
    const qs: PaperQ[] = []
    for (const src of shuffle(pool, rng)) {
      if (qs.length >= plan.vocab) break
      const q = makeQuestion(src.item.kind === 'word' ? 'cloze' : 'phrase', src, optionPool, rng)
      if (!q || !('parts' in q)) continue
      usedItems.add(`${src.unitId}:${src.item.id}`)
      qs.push({ n: n++, parts: q.parts, options: q.options, glosses: q.glosses, answer: q.answer, zh: q.zh,
        explain: `${src.item.text}：${src.item.zh}`, item: { unitId: src.unitId, itemId: src.item.id } })
    }
    if (qs.length) sections.push({ kind: 'vocab', title: SECTION_TITLES.vocab, questions: qs })
  }

  // 文法選擇
  if (plan.grammar) {
    const drills = pickDaily(drillPool(units).map(d => ({ value: d, tier: 0, group: `${d.unitId}:${d.point.id}` })), plan.grammar, rng, 1)
    const more = drills.length < plan.grammar
      ? pickDaily(drillPool(units).filter(d => !drills.includes(d)).map(d => ({ value: d, tier: 0 })), plan.grammar - drills.length, rng)
      : []
    const qs = [...drills, ...more].map(d => ({
      n: n++, prompt: d.drill.prompt, options: d.drill.options, answer: d.drill.answer, explain: d.drill.explain, zh: d.drill.zh,
      drill: { unitId: d.unitId, grammarId: d.point.id, drillId: d.drill.id },
    }))
    if (qs.length) sections.push({ kind: 'grammar', title: SECTION_TITLES.grammar, questions: qs })
  }

  // 綜合測驗: a passage (or two) with five blanks each, each blank with its own four options.
  if (plan.cloze) {
    const passages = Math.ceil(plan.cloze / 5)
    const usedUnits = new Set<string>()
    for (const block of shuffle(blocks(units, 6, 10), rng)) {
      if (sections.filter(s => s.kind === 'cloze').length >= passages) break
      if (usedUnits.has(block.unitId)) continue
      const slots = blankable(block, byId.get(block.unitId)!, optionPool, rng, ['word', 'phrase'])
      const pick = spread(slots, 5, rng)
      if (pick.size < 4) continue
      usedUnits.add(block.unitId)
      const blanks = new Map<number, { parts: Part[]; n: number }>()
      const qs: PaperQ[] = []
      for (const i of [...pick].sort((a, b) => a - b)) {
        const { src, q } = slots[i]!
        if (!('parts' in q)) continue
        blanks.set(i, { parts: q.parts, n })
        qs.push({ n: n++, options: q.options, glosses: q.glosses, answer: q.answer, zh: q.zh,
          explain: `${src.item.text}：${src.item.zh}`, item: { unitId: src.unitId, itemId: src.item.id } })
      }
      sections.push({ kind: 'cloze', title: SECTION_TITLES.cloze, source: block.title, passage: passageSegs(block, blanks), questions: qs })
    }
  }

  // 文意選填: one longer passage, single-word blanks, one shared list of options (+2 extra if fewer than 10 blanks).
  if (plan.fill) {
    const want = plan.fill
    for (const block of shuffle(blocks(units, 12, 18), rng)) {
      const slots = blankable(block, byId.get(block.unitId)!, optionPool, rng, ['word'])
      const pick = spread(slots, want, rng)
      if (pick.size < Math.min(want, 6)) continue
      const chosen = [...pick].sort((a, b) => a - b).map(i => ({ i, ...slots[i]! }))
      const word = (q: (typeof chosen)[number]['q']) => ('parts' in q ? q.options[q.answer] : '').toLowerCase()
      const answers = chosen.map(c => word(c.q))
      if (new Set(answers).size !== answers.length) continue
      const extras = shuffle(chosen.flatMap(c => ('parts' in c.q ? c.q.options.filter((_, k) => k !== c.q.answer) : [])
        .map(o => o.toLowerCase())).filter(o => !answers.includes(o)), rng)
      const options = shuffle([...answers, ...[...new Set(extras)].slice(0, answers.length < 10 ? 2 : 0)], rng)
      const blanks = new Map<number, { parts: Part[]; n: number }>()
      const qs: PaperQ[] = chosen.map(c => {
        const num = n++
        if ('parts' in c.q) blanks.set(c.i, { parts: c.q.parts, n: num })
        return { n: num, answer: options.indexOf(word(c.q)), zh: c.src.sentence?.zh,
          explain: `${c.src.item.text}（${c.src.item.pos ?? ''}）${c.src.item.zh}`, item: { unitId: c.src.unitId, itemId: c.src.item.id } }
      })
      sections.push({ kind: 'fill', title: SECTION_TITLES.fill, source: block.title, passage: passageSegs(block, blanks), options, questions: qs })
      break
    }
  }

  // 篇章結構: sentences taken out of a passage, put back from a list with one extra sentence.
  if (plan.structure) {
    const k = plan.structure
    for (const block of shuffle(blocks(units, k * 2 + 1, k * 2 + 4), rng)) {
      // Never the first sentence, and never two gaps side by side.
      const cand = shuffle(block.sentences.map((_, i) => i).filter(i => i > 0), rng)
      const gaps: number[] = []
      for (const i of cand) if (gaps.length < k && !gaps.some(g => Math.abs(g - i) < 2)) gaps.push(i)
      if (gaps.length < k) continue
      gaps.sort((a, b) => a - b)
      const others = units.filter(u => u.id !== block.unitId).flatMap(u => u.data.paragraphs.flatMap(p => p.sentences.map(s => s.text)))
      const extra = shuffle(others.length ? others : [], rng).find(t => t.length > 30 && t.length < 160)
      const options = shuffle([...gaps.map(g => block.sentences[g].text), ...(extra ? [extra] : [])], rng)
      const segs: Seg[] = []
      const qs: PaperQ[] = []
      block.sentences.forEach((line, i) => {
        if (i > 0) segs.push(block.paragraphStarts.has(i) ? { br: true } : { text: ' ' })
        if (gaps.includes(i)) {
          const num = n++
          segs.push({ blank: num })
          qs.push({ n: num, answer: options.indexOf(line.text), zh: line.zh })
        } else segs.push({ text: line.text })
      })
      sections.push({ kind: 'structure', title: SECTION_TITLES.structure, source: block.title, passage: segs, options, questions: qs })
      break
    }
  }

  // 閱讀測驗: a whole text with the tutor's reading questions.
  if (plan.reading) {
    const withReading = shuffle(units.filter(u => (u.data.reading?.length ?? 0) >= 2), rng)
    const u = withReading[0]
    if (u) {
      const segs: Seg[] = []
      u.data.paragraphs.forEach((p, pi) => {
        if (pi > 0) segs.push({ br: true })
        segs.push({ text: p.sentences.map(s => s.text).join(' ') })
      })
      const qs = shuffle(u.data.reading!, rng).slice(0, plan.reading).map(q => ({
        n: n++, prompt: q.prompt, options: q.options, answer: q.answer, explain: q.explain,
      }))
      sections.push({ kind: 'reading', title: SECTION_TITLES.reading, source: u.data.title, passage: segs, questions: qs })
    }
  }
  return sections
}

/** The right answer's text, for showing after handing in. */
export const answerText = (s: Section, q: PaperQ) => (q.options ?? s.options ?? [])[q.answer]

export const LETTERS = 'ABCDEFGHIJKL'

/** The article and its reading questions as a one-section paper. */
/**
 * 直接挑戰 for one unit: a 文法選擇 drill for every grammar point, then the reading questions
 * on the whole text. Questions are numbered across both sections.
 */
export function challengePaper(unit: Unit, rng: Rng = Math.random): Section[] {
  const grammar: PaperQ[] = shuffle(unit.grammar.filter(g => g.drills?.length), rng).map((g, i) => {
    const d = shuffle(g.drills!, rng)[0]
    return { n: i + 1, prompt: d.prompt, options: d.options, answer: d.answer, explain: d.explain, zh: d.zh,
      drill: { unitId: unit.id, grammarId: g.id, drillId: d.id } }
  })
  const [reading] = readingPaper(unit, rng)
  reading.questions = reading.questions.map(q => ({ ...q, n: q.n + grammar.length }))
  return [
    ...(grammar.length ? [{ kind: 'grammar' as const, title: SECTION_TITLES.grammar, questions: grammar }] : []),
    ...(reading.questions.length ? [reading] : []),
  ]
}

export function readingPaper(unit: Unit, rng: Rng = Math.random): Section[] {
  const passage: Seg[] = []
  unit.paragraphs.forEach((p, i) => {
    if (i > 0) passage.push({ br: true })
    passage.push({ text: p.sentences.map(s => s.text).join(' ') })
  })
  const questions = shuffle(unit.reading ?? [], rng).map((q, i) => ({ n: i + 1, prompt: q.prompt, options: q.options, answer: q.answer, explain: q.explain }))
  return [{ kind: 'reading', title: SECTION_TITLES.reading, source: unit.title, passage, questions }]
}
