import { useEffect, useState } from 'react'
import { useApp } from '../App'
import { activeUnits, dailyDone, dailyKey, db, setKv, type DailyKind } from '../lib/db'
import { dailyWordPool, drillKey, drillPool, pickDaily, type DrillRef } from '../lib/practice'
import { HARD_PREFIX } from '../lib/srs'
import { Icon, TopBar } from '../ui'
import Flashcards, { type DeckCard } from './Flashcards'
import { DrillRun } from './Grammar'
import Done from './Praise'

const DAILY_SIZE = 12
const markDone = async (kind: DailyKind) => setKv(dailyKey(kind), (await dailyDone(kind)) + 1)

/**
 * 每日單字: a dozen cards from every unit she has (課文 and 課外閱讀).
 * Due cards first, then 生難字, then words she hasn't seen, then the rest at random.
 */
async function pickWords(level: number): Promise<DeckCard[]> {
  const [units, cards, hard] = await Promise.all([
    activeUnits(), db.cards.toArray(), db.kv.where('key').startsWith(HARD_PREFIX).toArray(),
  ])
  const byId = new Map(cards.map(c => [c.itemId, c]))
  const hardIds = new Set(hard.flatMap(r => r.value as string[]))
  const now = Date.now()
  return pickDaily(dailyWordPool(units, level).map(c => {
    const card = byId.get(c.item.id)
    const tier = card && new Date(card.due).getTime() <= now ? 0 : hardIds.has(c.item.id) ? 1 : !card ? 2 : 3
    return { value: c, tier }
  }), DAILY_SIZE)
}

/**
 * 每日文法: a dozen drills from every unit's grammar. Ones she got wrong last time first,
 * then points she often misses, then ones she hasn't tried; at most two per point.
 */
async function pickDrills(): Promise<DrillRef[]> {
  const [units, rows] = await Promise.all([activeUnits(), db.drills.toArray()])
  const byId = new Map(rows.map(r => [r.id, r]))
  const weak = new Map<string, number>()
  for (const r of rows) weak.set(`${r.unitId}:${r.grammarId}`, (weak.get(`${r.unitId}:${r.grammarId}`) ?? 0) + r.wrong - r.right)
  return pickDaily(drillPool(units).map(d => {
    const row = byId.get(drillKey(d))
    const group = `${d.unitId}:${d.point.id}`
    const tier = row && !row.lastRight ? 0 : (weak.get(group) ?? 0) > 0 ? 1 : !row ? 2 : 3
    return { value: d, tier, group }
  }), DAILY_SIZE, Math.random, 2)
}

export function DailyWords() {
  const { go, settings, refreshRewards } = useApp()
  const [cards, setCards] = useState<DeckCard[] | null>(null)
  const [finished, setFinished] = useState(false)
  const [round, setRound] = useState(0)
  // Only the latest pick counts: a second one would swap the deck under the card she is on.
  useEffect(() => {
    let current = true
    pickWords(settings.level).then(c => { if (current) setCards(c) })
    return () => { current = false }
  }, [settings.level, round])

  if (!cards) return null
  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'home' })} title="每日單字" />
      {cards.length === 0 ? (
        <div className="card center"><Icon name="book" size={32} /><div>還沒有單字。</div></div>
      ) : finished ? (
        <Done title={`你好棒！完成了今天的 ${cards.length} 個單字！`}>
          <button className="btn primary" onClick={() => go({ name: 'home' })}>回首頁</button>
          <button className="btn" onClick={() => { setFinished(false); setCards(null); setRound(r => r + 1) }}>再來一組</button>
        </Done>
      ) : (
        <Flashcards key={round} cards={cards} doneLabel="完成"
          onDone={async () => { await markDone('words'); setFinished(true); refreshRewards() }} />
      )}
    </div>
  )
}

export function DailyGrammar() {
  const { go } = useApp()
  const [drills, setDrills] = useState<DrillRef[] | null>(null)
  const [round, setRound] = useState(0)
  const [finished, setFinished] = useState(false)
  useEffect(() => {
    let current = true
    pickDrills().then(d => { if (current) setDrills(d) })
    return () => { current = false }
  }, [round])

  if (!drills) return null
  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'home' })} title="每日文法" />
      {drills.length === 0 ? (
        <div className="card center"><Icon name="list" size={32} /><div>還沒有文法練習題。</div></div>
      ) : finished ? (
        <Done title={`你好棒！完成了今天的文法練習！`}>
          <button className="btn primary" onClick={() => go({ name: 'home' })}>回首頁</button>
          <button className="btn" onClick={() => { setFinished(false); setDrills(null); setRound(r => r + 1) }}>再來一組</button>
        </Done>
      ) : (
        <DrillRun key={round} drills={drills} doneLabel="完成" onDone={async () => { await markDone('grammar'); setFinished(true) }} />
      )}
    </div>
  )
}
