/**
 * 測驗: 單字抽考 (one kind of vocabulary question) and 綜合測驗 (a school-style
 * quiz mixing every kind). Questions come from the textbook's official words and
 * phrases in the units the student picks. Pure logic, no React or DB.
 */

import type { LexItem, Unit } from './types'

/** A sentence with its translation (the reading's sentences have one; examples don't). */
export interface Line { text: string; zh?: string }

/** A quiz item, and the reading sentence it's marked in, if any. */
export interface Src { item: LexItem; unitId: string; sentence?: Line }

export type QuizKind = 'enzh' | 'zhen' | 'spell' | 'forms' | 'cloze' | 'phrase' | 'order'

/** In the order a 綜合測驗 asks them, like the sections of a school quiz. */
export const KINDS: { kind: QuizKind; label: string }[] = [
  { kind: 'enzh', label: '看英文選中文' },
  { kind: 'zhen', label: '看中文選英文' },
  { kind: 'spell', label: '看中文拼英文' },
  { kind: 'forms', label: '單字變化' },
  { kind: 'cloze', label: '例句挖空' },
  { kind: 'phrase', label: '片語填空' },
  { kind: 'order', label: '段落排序' },
]
export const kindLabel = (k: QuizKind) => KINDS.find(x => x.kind === k)!.label

/** A piece of an example sentence; blanks are hidden until answered. */
export interface Part { text: string; blank?: boolean }

/** Four options; `glosses` give each one's other side (中文 for English, English for 中文), shown after answering. */
export interface Choice { options: string[]; glosses: string[]; answer: number }

export type QuizQuestion =
  | ({ id: string; kind: 'enzh' | 'zhen'; src: Src } & Choice)
  | ({ id: string; kind: 'phrase' | 'cloze'; src: Src; parts: Part[]; zh?: string } & Choice)
  | { id: string; kind: 'spell'; src: Src; hint: string }
  /** The forms typed in, plus the meaning picked from four. */
  | { id: string; kind: 'forms'; src: Src; base: string; labels: string[]; answers: string[]; meaning: Choice }
  | { id: string; kind: 'order'; unitId: string; title: string; sentences: Line[]; shuffled: number[] }

/** What 綜合測驗 asks, in order. The plain word questions are left to 單字抽考. */
export const MIXED_KINDS: QuizKind[] = ['forms', 'cloze', 'phrase', 'order']

type Rng = () => number

export function shuffle<T>(list: T[], rng: Rng = Math.random): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ---------- Answers ----------

/** Lower case, straight quotes, single spaces, no punctuation at the ends. */
export function norm(s: string) {
  return s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
    .replace(/^[.,!?;:"“”]+|[.,!?;:"“”]+$/g, '').trim()
}

// ---------- Phrase notation ----------
// Phrases are written like "take … into consideration", "mistake A for B",
// "prohibit sb/sth from N/V-ing", "compared with / to…", "throw away… / throw… away".

const PLACEHOLDER = /^(…|A|B|S|N|V|V-ing|N\/V-ing|sb|sth|sb\/sth|one's|one’s|\+)$/
const ARTICLES = new Set(['a', 'an', 'the'])

/** Words of one way of saying the phrase; placeholders stay as they are. */
function words(text: string) {
  return text
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[　-鿿＀-￯]+/g, ' ')
    .replace(/\.\.\.|…/g, ' … ')
    .replace(/,/g, ' ')
    .split(/\s+/).filter(Boolean)
}

/** Every way the phrase can be said, e.g. "compared with / to…" → compared with, compared to. */
export function phraseAlts(text: string): string[][] {
  const [left, right] = text.split(/\s+\/\s+/)
  const L = words(left)
  if (right === undefined) return [L]
  const R = words(right)
  if (R[0]?.toLowerCase() === L[0]?.toLowerCase()) return [L, R]
  return [[...L, ...R.slice(1)], [...L.slice(0, -1), ...R]]
}

const isPlaceholder = (w: string) => PLACEHOLDER.test(w)
export const keywords = (alt: string[]) => alt.filter(w => !isPlaceholder(w)).map(w => norm(w))

/** "m_____e A f_r B": the first and last letter of each word, the rest as gaps. */
export function letterHint(text: string) {
  return phraseAlts(text)[0]
    .map(w => isPlaceholder(w) || w.length <= 2 ? w : w[0] + '_'.repeat(w.length - 2) + w.at(-1))
    .join(' ')
}

/** Whether a typed answer spells the word or phrase (placeholders like sb/sth may be left out). */
export function spelledRight(typed: string, item: LexItem) {
  const got = words(norm(typed)).filter(w => !isPlaceholder(w)).map(norm)
  return phraseAlts(item.text).some(alt => {
    const want = keywords(alt)
    return want.length === got.length && want.every((w, i) => w === got[i])
  })
}

// ---------- Word forms ----------

// Little words that never change form (so "a" doesn't match "as").
const FIXED = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'from', 'with', 'as', 'into', 'onto',
  'up', 'down', 'out', 'off', 'over', 'back', 'away', 'through', 'and', 'than', 'not', 'no', 'if', 'though', 'beyond'])
const BE = ['be', 'am', 'is', 'are', 'was', 'were', 'been', 'being']
// Common irregular verbs, so phrases without forms entered still match their examples.
const IRREGULAR: Record<string, string[]> = {
  make: ['made'], take: ['took', 'taken'], give: ['gave', 'given'], go: ['went', 'gone'], come: ['came'],
  get: ['got', 'gotten'], find: ['found'], lose: ['lost'], hold: ['held'], keep: ['kept'], bring: ['brought'],
  think: ['thought'], buy: ['bought'], catch: ['caught'], teach: ['taught'], fall: ['fell', 'fallen'],
  feel: ['felt'], leave: ['left'], lead: ['led'], let: [], put: [], set: [], cut: [], run: ['ran'],
  see: ['saw', 'seen'], say: ['said'], tell: ['told'], speak: ['spoke', 'spoken'], break: ['broke', 'broken'],
  choose: ['chose', 'chosen'], drive: ['drove', 'driven'], write: ['wrote', 'written'], grow: ['grew', 'grown'],
  know: ['knew', 'known'], throw: ['threw', 'thrown'], blow: ['blew', 'blown'], wear: ['wore', 'worn'],
  tear: ['tore', 'torn'], win: ['won'], sweep: ['swept'], sell: ['sold'], send: ['sent'], spend: ['spent'],
  build: ['built'], stand: ['stood'], understand: ['understood'], meet: ['met'], pay: ['paid'], lay: ['laid'],
  begin: ['began', 'begun'], show: ['shown'], fight: ['fought'], seek: ['sought'], shed: [], have: ['has', 'had'],
  do: ['does', 'did', 'done'], stick: ['stuck'], hang: ['hung'], rise: ['rose', 'risen'], ride: ['rode', 'ridden'],
}

/** Spellings of a word in a sentence: -s, -ed, -ing and the like, plus any forms the tutor entered. */
export function inflections(word: string, extra: string[] = []) {
  const w = word.toLowerCase()
  if (w === 'be') return new Set(BE)
  if (FIXED.has(w)) return new Set([w])
  const out = new Set([w, w + 's', w + 'es', w + 'd', w + 'ed', w + 'ing', ...(IRREGULAR[w] ?? []), ...extra.map(norm)])
  if (w.endsWith('e')) out.add(w.slice(0, -1) + 'ing')
  if (/[^aeiou]y$/.test(w)) ['ied', 'ies'].forEach(s => out.add(w.slice(0, -1) + s))
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(w)) ['ed', 'ing'].forEach(s => out.add(w + w.at(-1) + s))
  return out
}

/** The past forms or plural a word's forms give, e.g. "stole, stolen" or "pl. identities". */
export function parseForms(item: LexItem): { base: string; labels: string[]; answers: string[] } | null {
  const f = item.forms?.trim()
  if (!f) return null
  const plural = /^pl\.\s*/i.test(f)
  const parts = f.replace(/^pl\.\s*/i, '').split(/\s*,\s*/).filter(Boolean)
  if (!plural && parts.length === 2) {
    const base = item.kind === 'phrase' ? words(item.text)[0] : item.text
    return { base, labels: ['過去式', '過去分詞'], answers: parts }
  }
  if (parts.length === 1 && item.kind === 'word' && (plural || /n\./.test(item.pos ?? ''))) {
    return { base: item.text, labels: ['複數'], answers: parts }
  }
  return null
}

const formsOf = (item: LexItem) => {
  const f = parseForms(item)
  return f && f.labels.length === 2 ? f.answers : []
}

// ---------- Example sentences ----------

interface Tok { text: string; start: number; end: number }
/** Lower case, without a possessive 's ("merchant's" → "merchant"). */
const bare = (w: string) => w.toLowerCase().replace(/['’]s$/, '')
const tokens = (s: string): Tok[] =>
  [...s.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)].map(m => ({ text: m[0], start: m.index!, end: m.index! + m[0].length }))

function partsOf(sentence: string, toks: Tok[], blanks: number[]): Part[] {
  const parts: Part[] = []
  let at = 0
  for (const i of [...blanks].sort((a, b) => a - b)) {
    const t = toks[i]
    if (t.start > at) parts.push({ text: sentence.slice(at, t.start) })
    parts.push({ text: t.text, blank: true })
    at = t.end
  }
  if (at < sentence.length) parts.push({ text: sentence.slice(at) })
  return parts
}

const clozeCache = new WeakMap<LexItem, Map<string, { parts: Part[]; answer: string } | null>>()

/** The sentence with the word blanked out, and the word as it appears there. */
export function wordCloze(item: LexItem, text = item.example): { parts: Part[]; answer: string } | null {
  if (!text) return null
  if (!clozeCache.has(item)) clozeCache.set(item, new Map())
  const cache = clozeCache.get(item)!
  if (!cache.has(text)) cache.set(text, findWord(item, text))
  return cache.get(text)!
}

/** How a word appears in its example: as it is, or with -s, -ing, or a past form. */
export function wordShape(item: LexItem, as: string) {
  const t = as.toLowerCase()
  return t === item.text.toLowerCase() ? 'base' : t.endsWith('ing') ? 'ing' : t.endsWith('s') ? 's' : 'past'
}

function findWord(item: LexItem, text: string): { parts: Part[]; answer: string } | null {
  if (item.kind !== 'word' || /\s/.test(item.text.trim())) return null
  const toks = tokens(text)
  const forms = inflections(item.text, formsOf(item))
  const i = toks.findIndex(t => forms.has(bare(t.text)))
  if (i < 0) return null
  return { parts: partsOf(text, toks, [i]), answer: toks[i].text }
}

/** The sentence with the phrase's words blanked out, wherever they fall. */
export function phraseCloze(item: LexItem, text = item.example): Part[] | null {
  if (item.kind !== 'phrase' || !text) return null
  const toks = tokens(text)
  const low = toks.map(t => bare(t.text))
  const extra = formsOf(item)
  // "be central to…" can also appear as "Central to …".
  const alts = phraseAlts(item.text).flatMap(alt => keywords(alt)[0] === 'be' ? [keywords(alt), keywords(alt).slice(1)] : [keywords(alt)])
  for (const kw of alts) {
    if (!kw.some(w => !ARTICLES.has(w))) continue
    const sets = kw.map((w, n) => n === 0 ? inflections(w, extra) : inflections(w))
    for (let start = 0; start < toks.length; start++) {
      const hit = match(low, kw, sets, start)
      if (hit) return partsOf(text, toks, hit)
    }
  }
  return null
}

/** Where to blank an item: its sentence in the reading first, else its example (with exampleZh if the tutor gave one). */
const linesOf = (s: Src): Line[] => [s.sentence, s.item.example ? { text: s.item.example, zh: s.item.exampleZh } : undefined].filter((l): l is Line => !!l)

export function wordBlank(s: Src) {
  for (const line of linesOf(s)) { const c = wordCloze(s.item, line.text); if (c) return { ...c, zh: line.zh } }
  return null
}

export function phraseBlank(s: Src) {
  for (const line of linesOf(s)) { const parts = phraseCloze(s.item, line.text); if (parts) return { parts, zh: line.zh } }
  return null
}

/**
 * Finds the keywords in order from `start`, a few words apart at most. An article
 * ("a", "the") may be missing, but where it is there it sits right next to the
 * following word, so "a change for the better" doesn't grab an unrelated "a".
 */
function match(low: string[], kw: string[], sets: Set<string>[], start: number): number[] | null {
  const hit: number[] = []
  let at = start
  for (let n = 0; n < kw.length; n++) {
    if (ARTICLES.has(kw[n])) {
      const next = sets[n + 1]
      if (low[at] === kw[n] && (!next || next.has(low[at + 1]))) { hit.push(at); at++ }
      continue
    }
    if (hit.length === 0 && !sets[n].has(low[at])) return null
    const limit = hit.length === 0 ? at : Math.min(low.length - 1, at + 8)
    let found = -1
    for (let j = at; j <= limit; j++) if (sets[n].has(low[j])) { found = j; break }
    if (found < 0) return null
    hit.push(found)
    at = found + 1
  }
  return hit.length ? hit : null
}

// ---------- Building questions ----------

const key = (s: Src) => `${s.item.kind}:${s.item.text.toLowerCase()}`

/** Names, places and acronyms (France, Jean Valjean, UNESCO) aren't vocabulary to quiz. */
export const isName = (item: LexItem) => item.kind === 'word' && /^[A-Z]/.test(item.text)

/** The official words and/or phrases of the picked units, each once, with the reading sentence each is marked in. */
export function quizPool(units: { id: string; data: Unit }[], opts: { words: boolean; phrases: boolean }): Src[] {
  const seen = new Set<string>()
  return units.flatMap(u => {
    const marked = new Map<string, Line>()
    for (const p of u.data.paragraphs) for (const st of p.sentences) for (const m of st.marks ?? []) {
      if (!marked.has(m.ref)) marked.set(m.ref, { text: st.text, zh: st.zh })
    }
    return u.data.items.filter(i => i.official && !isName(i)).map(item => ({ item, unitId: u.id, sentence: marked.get(item.id) }))
  })
    .filter(s => (s.item.kind === 'word' ? opts.words : opts.phrases))
    .filter(s => !seen.has(key(s)) && !!seen.add(key(s)))
}

/**
 * Three wrong options with different meanings, best first by `score` (lower is
 * better; ties are random). Each comes back with the item it is about.
 */
function distractors(src: Src, value: (s: Src) => string | null, score: (s: Src) => number, pool: Src[], rng: Rng, n = 3) {
  const seen = new Set([value(src), src.item.zh])
  const ranked = shuffle(pool, rng).map(s => ({ s, v: value(s), at: score(s) })).sort((a, b) => a.at - b.at)
  const out: { s: Src; v: string }[] = []
  for (const { s, v } of ranked) {
    if (v === null || seen.has(v) || seen.has(s.item.zh)) continue
    seen.add(v); seen.add(s.item.zh)
    out.push({ s, v })
    if (out.length === n) break
  }
  return out
}

/** Four options in random order, each with its gloss, or null if there aren't enough other items. */
function choice(src: Src, value: (s: Src) => string | null, gloss: (i: LexItem) => string,
  score: (s: Src) => number, pool: Src[], rng: Rng): Choice | null {
  const right = value(src)
  if (right === null) return null
  const wrong = distractors(src, value, score, pool, rng)
  if (wrong.length < 3) return null
  const all = shuffle([{ s: src, v: right }, ...wrong], rng)
  return { options: all.map(o => o.v), glosses: all.map(o => gloss(o.s.item)), answer: all.findIndex(o => o.s === src) }
}

const samePos = (src: Src) => (s: Src) => (s.item.kind === src.item.kind ? 0 : 2) + (s.item.pos === src.item.pos ? 0 : 1)
const zhOf = (i: LexItem) => i.zh
const enOf = (i: LexItem) => i.text

/** How many words a phrase blanks out (its first way of saying it, without placeholders). */
const phraseLength = (text: string) => keywords(phraseAlts(text)[0]).length

/**
 * One question of a kind about an item, or null if the item can't make one
 * (no sentence to blank, no forms, not enough other words for options).
 * `pool` supplies the wrong options; pass every unit's items so there are enough.
 */
export function makeQuestion(kind: Exclude<QuizKind, 'order'>, src: Src, pool: Src[], rng: Rng = Math.random): QuizQuestion | null {
  const id = `${kind}:${src.unitId}:${src.item.id}`
  switch (kind) {
    case 'enzh': { const c = choice(src, s => s.item.zh, enOf, samePos(src), pool, rng); return c && { id, kind, src, ...c } }
    case 'zhen': { const c = choice(src, s => s.item.text, zhOf, samePos(src), pool, rng); return c && { id, kind, src, ...c } }
    case 'spell': return src.item.kind === 'word' ? { id, kind, src, hint: letterHint(src.item.text) } : null
    case 'forms': {
      const f = parseForms(src.item)
      const meaning = f && choice(src, s => s.item.zh, enOf, samePos(src), pool, rng)
      return f && meaning && { id, kind, src, ...f, meaning }
    }
    case 'cloze': {
      const c = wordBlank(src)
      if (!c) return null
      // Other words as they appear in their own sentences, in the same form (all -ed, all -s…),
      // so the form doesn't give the answer away.
      const shape = wordShape(src.item, c.answer)
      const as = (s: Src) => s === src ? c.answer.toLowerCase() : wordBlank(s)?.answer.toLowerCase() ?? null
      const score = (s: Src) => (wordShape(s.item, as(s) ?? '') === shape ? 0 : 2) + (s.item.pos === src.item.pos ? 0 : 1)
      const words = pool.filter(s => s.item.kind === 'word')
      const ch = choice(src, as, zhOf, score, words, rng)
      return ch && { id, kind, src, parts: c.parts, zh: c.zh, ...ch }
    }
    case 'phrase': {
      const c = phraseBlank(src)
      if (!c) return null
      // Other phrases with as many words as there are blanks, so the length doesn't give it away.
      const blanks = c.parts.filter(p => p.blank).length
      const score = (s: Src) => Math.abs(phraseLength(s.item.text) - blanks) * 10 + (s.item.pos === src.item.pos ? 0 : 1)
      const ch = choice(src, s => s.item.text, zhOf, score, pool.filter(s => s.item.kind === 'phrase'), rng)
      return ch && { id, kind, src, parts: c.parts, zh: c.zh, ...ch }
    }
  }
}

export interface ParagraphSrc { id: string; unitId: string; title: string; sentences: Line[] }

/** Up to five sentences in a row from a paragraph, shuffled (never already in order). */
export function orderQuestion(p: ParagraphSrc, rng: Rng = Math.random, size = 5): QuizQuestion | null {
  if (p.sentences.length < 3) return null
  const len = Math.min(size, p.sentences.length)
  const from = Math.floor(rng() * (p.sentences.length - len + 1))
  const sentences = p.sentences.slice(from, from + len)
  let shuffled = shuffle(sentences.map((_, i) => i), rng)
  if (shuffled.every((v, i) => v === i)) shuffled = [...shuffled.slice(1), shuffled[0]]
  return { id: `order:${p.id}:${from}`, kind: 'order', unitId: p.unitId, title: p.title, sentences, shuffled }
}

export type VocabType = 'spell' | 'enzh' | 'zhen' | 'mix'
export const VOCAB_TYPES: { type: VocabType; label: string }[] = [
  { type: 'spell', label: '拼寫' }, { type: 'enzh', label: '英選中' }, { type: 'zhen', label: '中選英' }, { type: 'mix', label: '綜合' },
]

/** 單字抽考: up to n items from the pool, all one kind of question (or a random mix of the three). Phrases are never spelled. */
export function vocabQuiz(pool: Src[], optionPool: Src[], type: VocabType, n: number, rng: Rng = Math.random): QuizQuestion[] {
  const out: QuizQuestion[] = []
  for (const src of shuffle(pool, rng)) {
    if (out.length >= n) break
    const kinds = type === 'mix' ? shuffle(['spell', 'enzh', 'zhen'] as const, rng) : [type]
    const q = kinds.map(k => makeQuestion(k, src, optionPool, rng)).find(Boolean)
    if (q) out.push(q)
  }
  return out
}

const WEIGHTS: Partial<Record<QuizKind, number>> = { forms: 2, cloze: 4, phrase: 4, order: 1 }
// Scarce kinds pick their items first so they aren't used up by the common ones.
const FILL_ORDER: QuizKind[] = ['order', 'forms', 'phrase', 'cloze']
const TOP_UP: QuizKind[] = ['cloze', 'phrase', 'forms']

/** 綜合測驗: n questions spread over the kinds the range allows, each item asked once, grouped by kind. */
export function mixedQuiz(pool: Src[], optionPool: Src[], paragraphs: ParagraphSrc[], n: number, rng: Rng = Math.random): QuizQuestion[] {
  const can = (k: QuizKind) => k === 'order'
    ? paragraphs.filter(p => p.sentences.length >= 3).length
    : pool.filter(s => makeQuestion(k, s, optionPool, () => 0.5)).length
  const caps = Object.fromEntries(MIXED_KINDS.map(kind => [kind, kind === 'order' ? Math.min(3, can(kind)) : can(kind)])) as Record<QuizKind, number>
  const kinds = MIXED_KINDS.filter(k => caps[k] > 0)
  const total = kinds.reduce((s, k) => s + WEIGHTS[k]!, 0)
  // Largest remainder, so the parts add up to n.
  const raw = kinds.map(k => ({ k, v: (n * WEIGHTS[k]!) / total }))
  const target = Object.fromEntries(raw.map(r => [r.k, Math.floor(r.v)])) as Record<QuizKind, number>
  let left = n - raw.reduce((s, r) => s + Math.floor(r.v), 0)
  for (const r of [...raw].sort((a, b) => (b.v % 1) - (a.v % 1))) if (left-- > 0) target[r.k]++

  const used = new Set<string>()
  const byKind = new Map<QuizKind, QuizQuestion[]>(KINDS.map(k => [k.kind, []]))
  const items = shuffle(pool, rng)
  const take = (k: QuizKind) => {
    if (k === 'order') {
      const p = shuffle(paragraphs, rng).find(p => !used.has(`p:${p.id}`) && p.sentences.length >= 3)
      if (!p) return false
      used.add(`p:${p.id}`)
      const q = orderQuestion(p, rng)
      if (q) byKind.get(k)!.push(q)
      return !!q
    }
    for (const s of items) {
      if (used.has(key(s))) continue
      const q = makeQuestion(k, s, optionPool, rng)
      if (q) { used.add(key(s)); byKind.get(k)!.push(q); return true }
    }
    return false
  }
  let short = 0
  for (const k of FILL_ORDER) for (let i = 0; i < (target[k] ?? 0); i++) if (!take(k)) short++
  // Kinds that ran out of items: ask more of the common kinds instead.
  for (let progress = true; short > 0 && progress;) {
    progress = false
    for (const k of TOP_UP) if (short > 0 && take(k)) { short--; progress = true }
  }
  return MIXED_KINDS.flatMap(kind => shuffle(byKind.get(kind)!, rng))
}
