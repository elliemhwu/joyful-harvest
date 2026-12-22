import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { itemTitle, kindLabel, termSpeech } from '../lib/content'
import { db, getKv, setKv } from '../lib/db'
import {
  canUndo, currentId, finished, initDeck, mark, nextRound, roundDone, roundGrades, tally, undo,
  type DeckState, type Grade, type Mark,
} from '../lib/flashcards'
import { speak, stopSpeech } from '../lib/speech'
import { HARD_PREFIX, rate, Rating, setHard } from '../lib/srs'
import type { StudyItem } from '../lib/types'
import { Bar, Icon } from '../ui'
import ItemDetails from './ItemDetails'
import { VerseLine } from './Praise'

export interface DeckCard { item: StudyItem; unitId: string }

interface Prefs { front: 'en' | 'zh'; autoSpeak: boolean; shuffle: boolean }
const DEFAULT_PREFS: Prefs = { front: 'en', autoSpeak: true, shuffle: false }
const PREFS_KEY = 'flashcardPrefs'

/** How far a card has to be dragged to count as a swipe. */
const SWIPE_PX = 90
/** Auto-play: time on each side of a card. */
const AUTO_SIDE_MS = 2500

const GRADE: Record<Grade, typeof Rating.Good | typeof Rating.Hard | typeof Rating.Again> = {
  good: Rating.Good, hard: Rating.Hard, again: Rating.Again,
}

/** What the speaker reads: just the term for words, the example for grammar. */
function speechOf(item: StudyItem) {
  return item.kind === 'grammar' ? item.examples?.[0] : termSpeech(item.text)
}

/**
 * The one flashcard mode, modelled on Quizlet: tap to flip, swipe right
 * 知道了 / left 還在學習, undo, auto-play, and a ☆ that puts the card on the
 * unit's 生難字 pile. Cards still being learned come back round after round.
 * Spaced repetition is scheduled behind the scenes when a round ends.
 */
export default function Flashcards({ cards, onDone, doneLabel = '完成' }: {
  cards: DeckCard[]; onDone: () => void; doneLabel?: string
}) {
  const prefs = useLiveQuery(() => getKv<Prefs>(PREFS_KEY, DEFAULT_PREFS)) ?? null
  if (!prefs) return null
  return <Deck cards={cards} onDone={onDone} doneLabel={doneLabel} prefs={{ ...DEFAULT_PREFS, ...prefs }} />
}

function Deck({ cards, onDone, doneLabel, prefs }: { cards: DeckCard[]; onDone: () => void; doneLabel: string; prefs: Prefs }) {
  const byId = useMemo(() => new Map(cards.map(c => [c.item.id, c])), [cards])
  const [deck, setDeck] = useState<DeckState>(() => initDeck(cards.map(c => c.item.id), { shuffle: prefs.shuffle }))
  const [flipped, setFlipped] = useState(false)
  const [autoplay, setAutoplay] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  // Dragging moves the card element directly (no React render per finger move), so it stays smooth.
  const cardEl = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; dx: number; moved: boolean; frame: number } | null>(null)
  const flying = useRef(false)
  const lastRead = useRef('')

  // ☆ = on the unit's 生難字 pile. Stars the student set here win over scheduling.
  const unitIds = useMemo(() => [...new Set(cards.map(c => c.unitId))], [cards])
  const hard = useLiveQuery(async () => {
    const rows = await db.kv.bulkGet(unitIds.map(u => HARD_PREFIX + u))
    return new Set(rows.flatMap((r, i) => ((r?.value as string[] | undefined) ?? []).map(id => `${unitIds[i]}:${id}`)))
  }, [unitIds]) ?? new Set<string>()
  const starred = useRef(new Map<string, boolean>())

  // Ratings are saved when a round ends (so undo stays simple), or when leaving mid-round.
  // Each answer is saved once, keyed by its place in the round.
  const saved = useRef(new Set<string>())
  const save = async (s: DeckState) => {
    for (const { id, grade, at } of roundGrades(s)) {
      const key = `${s.round}:${at}:${id}`
      const c = byId.get(id)
      if (saved.current.has(key) || !c) continue
      saved.current.add(key)
      await rate(id, c.unitId, GRADE[grade])
      const star = starred.current.get(`${c.unitId}:${id}`)
      if (star !== undefined) await setHard(c.unitId, id, star)
    }
  }
  const latest = useRef(deck)
  latest.current = deck
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => { stopSpeech(); void save(latest.current) }, [])
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (roundDone(deck)) void save(deck) }, [deck])

  const id = currentId(deck)
  const card = id ? byId.get(id) : undefined
  const item = card?.item
  const say = item && speechOf(item)
  const enFront = prefs.front === 'en'

  // Read the English when it comes into view: on a new card (English front) or on flipping to it.
  useEffect(() => {
    if (!item || !say || !prefs.autoSpeak || item.kind === 'grammar' || enFront === flipped) return
    // Once per appearance (React may run effects twice in development).
    const key = `${deck.round}:${deck.index}:${flipped}`
    if (lastRead.current === key) return
    lastRead.current = key
    speak(say)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [id, flipped, deck.round])

  /** Puts the card at dx (0 = resting), with the 知道了 / 還在學習 frame fading in as it goes. */
  const place = (dx: number, motion: '' | 'settle' | 'flying' = '') => {
    const el = cardEl.current
    if (!el) return
    el.classList.toggle('settle', motion === 'settle')
    el.classList.toggle('flying', motion === 'flying')
    el.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 18}deg)` : ''
    el.style.setProperty('--swipe', String(Math.min(1, Math.abs(dx) / SWIPE_PX)))
    el.dataset.dir = dx > 0 ? 'know' : dx < 0 ? 'learning' : ''
  }
  // A new card (or one brought back by undo) starts in the middle, before it is painted.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { flying.current = false; place(0) }, [id, deck.round])

  const go = (m: Mark) => {
    setFlipped(false)
    setDeck(d => mark(d, m))
  }

  /**
   * Sorts the current card. A swipe lets the card fly off the side first; buttons and
   * arrow keys sort at once, so quick taps are never lost.
   */
  const sort = (m: 'know' | 'learning', fly = false) => {
    if (!item || flying.current) return
    setAutoplay(false)
    if (!fly) return go(m)
    flying.current = true
    place((m === 'know' ? 1 : -1) * window.innerWidth * 1.2, 'flying')
    setTimeout(() => go(m), 180)
  }

  const back = () => {
    setAutoplay(false)
    lastRead.current = ''
    setFlipped(false)
    setDeck(undo)
  }

  // Auto-play: show the front, flip, then move on without sorting.
  useEffect(() => {
    if (!autoplay || !item) return
    const t = setTimeout(() => flipped ? go('skip') : setFlipped(true), AUTO_SIDE_MS)
    return () => clearTimeout(t)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [autoplay, flipped, id])
  useEffect(() => { if (roundDone(deck)) setAutoplay(false) }, [deck])

  // Keyboard, for computers: ← still learning, → know, space flips.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || showSettings) return
      if (e.key === 'ArrowRight') sort('know')
      else if (e.key === 'ArrowLeft') sort('learning')
      else if (e.key === ' ') { e.preventDefault(); setFlipped(f => !f) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const onDown = (e: PointerEvent) => {
    if (flying.current) return
    drag.current = { x: e.clientX, dx: 0, moved: false, frame: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    d.dx = e.clientX - d.x
    if (Math.abs(d.dx) > 6) d.moved = true
    // At most one move per screen frame.
    if (d.moved && !d.frame) d.frame = requestAnimationFrame(() => { d.frame = 0; if (drag.current === d) place(d.dx) })
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    cancelAnimationFrame(d.frame)
    if (!d.moved) { setAutoplay(false); setFlipped(f => !f); return }
    if (d.dx > SWIPE_PX) sort('know', true)
    else if (d.dx < -SWIPE_PX) sort('learning', true)
    else place(0, 'settle')
  }
  const onCancel = () => {
    const d = drag.current
    drag.current = null
    if (d) { cancelAnimationFrame(d.frame); place(0, 'settle') }
  }

  const toggleStar = () => {
    if (!card) return
    const key = `${card.unitId}:${card.item.id}`
    const on = !hard.has(key)
    starred.current.set(key, on)
    void setHard(card.unitId, card.item.id, on)
  }

  const setPrefs = (patch: Partial<Prefs>) => setKv(PREFS_KEY, { ...prefs, ...patch })

  const t = tally(deck)
  const total = deck.order.length

  const header = (
    <div className="fc-head">
      <div className="fc-top">
        <span />
        <span className="fc-count">{Math.min(deck.index + 1, total)} / {total}</span>
        <button className="icon-btn" aria-label="單字卡設定" aria-expanded={showSettings} onClick={() => setShowSettings(v => !v)}>
          <Icon name="sliders" />
        </button>
      </div>
      <Bar value={deck.index / Math.max(1, total)} />
      <div className="fc-piles">
        <span className="pile learning" aria-label={`還在學習 ${t.learning}`}>{t.learning}</span>
        {deck.round > 1 && <span className="muted small">第 {deck.round} 輪</span>}
        <span className="pile know" aria-label={`知道了 ${t.know}`}>{t.know}</span>
      </div>
      {showSettings && (
        <div className="card fc-settings" role="dialog" aria-label="單字卡設定">
          <div className="row">
            <span>卡片正面</span>
            <div className="seg" role="radiogroup" aria-label="卡片正面">
              {(['en', 'zh'] as const).map(f => (
                <button key={f} role="radio" aria-checked={prefs.front === f} className={prefs.front === f ? 'on' : ''}
                  onClick={() => { setPrefs({ front: f }); setFlipped(false) }}>{f === 'en' ? '英文' : '中文'}</button>
              ))}
            </div>
          </div>
          <label className="row"><span>自動唸英文</span>
            <input type="checkbox" checked={prefs.autoSpeak} onChange={e => setPrefs({ autoSpeak: e.target.checked })} /></label>
          <label className="row"><span>隨機順序（下一輪起）</span>
            <input type="checkbox" checked={prefs.shuffle} onChange={e => setPrefs({ shuffle: e.target.checked })} /></label>
        </div>
      )}
    </div>
  )

  if (finished(deck)) {
    return (
      <div className="stack">
        {header}
        <div className="card center fc-end">
          <Icon name="star" size={32} />
          <div className="h2">太棒了！全部 {cards.length} 張都知道了！</div>
          {deck.round > 1 && <div className="muted small">一共 {deck.round} 輪</div>}
        </div>
        <button className="btn primary" onClick={onDone}>{doneLabel}</button>
      </div>
    )
  }

  if (roundDone(deck)) {
    const left = t.learning + t.skipped
    return (
      <div className="stack">
        {header}
        <div className="card center fc-end">
          <div className="h2">很好！這一輪完成了</div>
          <div className="fc-tally">
            <span className="pile know">{t.know}</span> 知道了
            <span className="pile learning">{left}</span> 還在學習
          </div>
          <VerseLine at="cards" />
        </div>
        <button className="btn primary" onClick={() => { setFlipped(false); setDeck(d => nextRound(d, { shuffle: prefs.shuffle })) }}>
          繼續複習 {left} 張
        </button>
      </div>
    )
  }

  if (!card || !item) return null
  const isStar = hard.has(`${card.unitId}:${item.id}`)

  const english = (
    <>
      <span className={`kind kind-${item.kind}`}>{kindLabel(item)}</span>
      <span className={itemTitle(item).length > 24 ? 'fc-term long' : 'fc-term'}>{itemTitle(item)}</span>
    </>
  )
  const chinese = (
    <>
      <span className={item.zh.length > 14 ? 'fc-zh long' : 'fc-zh'}>{item.zh}</span>
      <span className="fc-details"><ItemDetails item={item} zh={false} /></span>
    </>
  )
  const face = (side: 'front' | 'back', body: ReactNode) => (
    <div className={`fc-face ${side}`} aria-hidden={(side === 'back') !== flipped}>
      <div className="fc-face-top">
        {say ? (
          <button className="icon-btn" aria-label={item.kind === 'grammar' ? '聽例句' : '聽發音'}
            onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); speak(say) }}>
            <Icon name="volume" />
          </button>
        ) : <span />}
        <button className={isStar ? 'icon-btn star on' : 'icon-btn star'} aria-label="生難字（加星號）" aria-pressed={isStar}
          onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); toggleStar() }}>
          <Icon name="star" />
        </button>
      </div>
      <div className="fc-body">{body}</div>
    </div>
  )

  return (
    <div className="stack">
      {header}

      <div className="fc-scene">
        <div ref={cardEl} className="fc-drag"
          role="button" tabIndex={0} aria-label={flipped ? '翻回正面' : '翻面'}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
          onKeyDown={e => { if (e.key === 'Enter') setFlipped(f => !f) }}
        >
          <div key={`${deck.round}-${id}`} className={`fc-inner ${flipped ? 'flipped' : ''}`}>
            {face('front', enFront ? english : chinese)}
            {face('back', enFront ? chinese : english)}
          </div>
          <div className="fc-verdict know" aria-hidden="true">知道了</div>
          <div className="fc-verdict learning" aria-hidden="true">還在學習</div>
        </div>
      </div>

      <div className="fc-controls">
        <button className="icon-btn" aria-label="復原上一張" disabled={!canUndo(deck)} onClick={back}>
          <Icon name="undo" />
        </button>
        <button className="btn fc-sort learning" onClick={() => sort('learning')}>✕ 還在學習</button>
        <button className="btn fc-sort know" onClick={() => sort('know')}>✓ 知道了</button>
        <button className={autoplay ? 'icon-btn playing' : 'icon-btn'} aria-label={autoplay ? '停止自動播放' : '自動播放'}
          aria-pressed={autoplay} onClick={() => setAutoplay(a => !a)}>
          <Icon name={autoplay ? 'pause' : 'play'} />
        </button>
      </div>
    </div>
  )
}
