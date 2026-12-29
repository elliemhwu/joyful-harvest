import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../App'
import { db } from '../lib/db'
import { isHighlighted, itemMap, itemTitle, termSpeech } from '../lib/content'
import { speak } from '../lib/speech'
import type { Paragraph, Sentence, StudyItem, Unit } from '../lib/types'
import { Icon } from '../ui'
import ItemDetails from './ItemDetails'
import { useReadAloud } from '../lib/readAloud'
import ReadAloudBar from './ReadAloud'

interface Range { start: number; end: number; ref: string }

function findRanges(s: Sentence): Range[] {
  const out: Range[] = []
  for (const m of s.marks ?? []) {
    let idx = -1
    for (let n = 0; n < (m.nth ?? 1); n++) idx = s.text.indexOf(m.text, idx + 1)
    if (idx >= 0) out.push({ start: idx, end: idx + m.text.length, ref: m.ref })
  }
  return out
}

/** Splits a sentence at every mark boundary so nested marks (a word inside a grammar pattern) both render. */
export function segments(s: Sentence) {
  const ranges = findRanges(s)
  const cuts = [...new Set([0, s.text.length, ...ranges.flatMap(r => [r.start, r.end])])].sort((a, b) => a - b)
  return cuts.slice(0, -1).map((a, i) => {
    const b = cuts[i + 1]
    const covering = ranges.filter(r => r.start <= a && r.end >= b)
      .sort((x, y) => (x.end - x.start) - (y.end - y.start))
    return { text: s.text.slice(a, b), covering }
  })
}

export default function ReadView({ unit, paragraph, onDone, title = '先自己試著讀讀看', doneLabel = "我讀完了 I'm done reading" }: {
  unit: Unit; paragraph: Paragraph; onDone: (taps: number) => void; title?: string; doneLabel?: string
}) {
  const { settings } = useApp()
  const items = useMemo(() => itemMap(unit), [unit])
  const known = useLiveQuery(() => db.known.toArray().then(r => new Set(r.map(k => k.itemId))), [], new Set<string>())
  const [selected, setSelected] = useState<{ item: StudyItem; sentenceId: string; here: StudyItem[] } | null>(null)
  const selectedWord = selected?.here
  const [showZh, setShowZh] = useState<Set<string>>(new Set())
  const [allZh, setAllZh] = useState(false)
  const [taps, setTaps] = useState(0)
  const texts = useMemo(() => paragraph.sentences.map(s => s.text), [paragraph])
  const player = useReadAloud(texts)
  const card = useRef<HTMLDivElement>(null)
  const tapped = useRef<HTMLElement | null>(null)

  // A tap anywhere but the card closes it; a tap on another word switches to that word instead.
  useEffect(() => {
    if (!selected) return
    const close = (e: MouseEvent) => {
      const path = e.composedPath()
      if (card.current && path.includes(card.current)) return
      if (path.some(n => n instanceof HTMLElement && n.dataset.word !== undefined)) return
      setSelected(null)
    }
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [selected])

  // If the card would cover the word she tapped, move the text up just enough.
  useEffect(() => {
    if (!selectedWord || !card.current || !tapped.current) return
    const over = tapped.current.getBoundingClientRect().bottom + 16 - card.current.getBoundingClientRect().top
    if (over > 0) window.scrollBy({ top: over, behavior: 'smooth' })
  }, [selectedWord])

  const toggleZh = (id: string) => setShowZh(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  const toggleKnown = async (id: string) => {
    if (known.has(id)) await db.known.delete(id)
    else await db.known.put({ itemId: id })
  }

  return (
    <div className="stack">
      <div className="h2">{title}</div>
      <div className="legend">
        <span><span className="hl-word">word</span></span>
        <span><span className="hl-phrase">phrase</span></span>
        <span><span className="hl-grammar">grammar</span></span>
        <span className="muted">不確定的地方就點一下</span>
      </div>

      <div className={`card reading ${allZh ? 'with-zh' : ''}`}>
        {paragraph.sentences.map((s, si) => (
          <span key={s.id} className={player.status !== 'idle' && player.at === si ? 'sentence now' : 'sentence'}>
            {segments(s).map((seg, i) => {
              if (!seg.covering.length) return <span key={i}>{seg.text}</span>
              const cls = seg.covering.map(r => {
                const item = items.get(r.ref)
                return item && isHighlighted(item, settings.level, known) ? `hl-${item.kind}` : 'hl-quiet'
              }).join(' ')
              const active = selected && seg.covering.some(r => r.ref === selected.item.id)
              return (
                <span key={i} role="button" tabIndex={0} data-word className={`${cls}${active ? ' hl-active' : ''}`}
                  onClick={e => {
                    // A word inside a phrase or pattern belongs to both: open the word, offer the others.
                    const here = [...new Set(seg.covering.map(r => items.get(r.ref)).filter(x => !!x))]
                    if (!here.length) return
                    tapped.current = e.currentTarget
                    setSelected({ item: here[0], sentenceId: s.id, here })
                    setTaps(t => t + 1)
                  }}>
                  {seg.text}
                </span>
              )
            })}
            {(allZh || showZh.has(s.id)) && <span className="zh-line">{s.zh}</span>}
            {' '}
          </span>
        ))}
      </div>

      {/* The word card takes the player's place while it is open; playback carries on. */}
      {!selected && <ReadAloudBar player={player} total={paragraph.sentences.length} />}
      <button className="btn ghost" onClick={() => setAllZh(v => !v)}>{allZh ? '隱藏中文' : '全部中文'}</button>
      <button className="btn primary" onClick={() => onDone(taps)}>{doneLabel}</button>

      {selected && <div className="word-card-space" />}
      {selected && (
        <div ref={card} className="card word-card" role="dialog" aria-label="單字說明">
          <div className="row">
            <span className="h2">{itemTitle(selected.item)}</span>
            <span className="row nowrap">
              <button className="icon-btn" aria-label="發音"
                onClick={() => speak(selected.item.kind === 'grammar' ? selected.item.examples?.[0] ?? '' : termSpeech(selected.item.text))}>
                <Icon name="volume" />
              </button>
              <button className="icon-btn" aria-label="關閉" onClick={() => setSelected(null)}>✕</button>
            </span>
          </div>
          {selected.here.length > 1 && (
            <div className="also" role="group" aria-label="同一處的單字、片語和文法">
              {selected.here.map(i => (
                <button key={i.id} className={i.id === selected.item.id ? 'chip on' : 'chip'} aria-pressed={i.id === selected.item.id}
                  onClick={() => setSelected({ ...selected, item: i })}>{itemTitle(i)}</button>
              ))}
            </div>
          )}
          <div className="popup-details">
            <ItemDetails item={selected.item} examples={selected.item.kind === 'grammar'} />
          </div>
          <div className="row gap">
            <button className="btn small-btn" onClick={() => toggleZh(selected.sentenceId)}>
              {showZh.has(selected.sentenceId) ? '隱藏整句中文' : '看整句中文'}
            </button>
            <button className="btn small-btn" onClick={() => toggleKnown(selected.item.id)}>
              {known.has(selected.item.id) ? <><Icon name="check" size={16} /> 我會了</> : '我會這個'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
