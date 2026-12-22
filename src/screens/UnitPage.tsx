import { useLiveQuery } from 'dexie-react-hooks'
import { useApp } from '../App'
import { isChallenge, officialItems, paragraphName } from '../lib/content'
import { challengeKey, db, getKv, readingKey, type ChallengeBest } from '../lib/db'
import { hardItems } from '../lib/srs'
import { Icon, TopBar } from '../ui'
import { VerseLine } from './Praise'

/** Everything for one 課文 or article: its paragraphs, 直接挑戰, the whole-text test and its word piles. */
export default function UnitPage({ unitId }: { unitId: string }) {
  const { go } = useApp()
  const data = useLiveQuery(async () => {
    const [stored, rows, hard, challenge, reading] = await Promise.all([
      db.units.get(unitId), db.paragraphs.where('unitId').equals(unitId).toArray(), hardItems(unitId),
      getKv<ChallengeBest | null>(challengeKey(unitId), null), getKv<ChallengeBest | null>(readingKey(unitId), null),
    ])
    return stored ? { unit: stored.data, done: new Set(rows.map(r => r.id)), hard: hard.length, challenge, reading } : null
  }, [unitId])

  if (!data) return null
  const { unit, done } = data
  const best = (b: ChallengeBest | null) => (b ? ` · 最佳 ${b.best}/${b.total}` : '')
  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'home' })} title={unit.title} />
      {unit.titleZh && <div className="muted center">{unit.titleZh}</div>}

      {isChallenge(unit) && (
        <button className="btn primary" onClick={() => go({ name: 'challenge', unitId })}>
          <Icon name="star" size={18} /> 直接挑戰{best(data.challenge)}
        </button>
      )}

      <div className="card">
        <div className="tile-title">一段一段學</div>
        <div className="stamps large">
          {unit.paragraphs.map((p, i) => (
            <button key={p.id} className={done.has(p.id) ? 'stamp on' : 'stamp'} aria-label={paragraphName(p, i)}
              onClick={() => go({ name: 'session', unitId, paragraphId: p.id })}>
              {done.has(p.id) ? <Icon name="check" size={20} /> : i + 1}
            </button>
          ))}
        </div>
      </div>

      {(unit.reading?.length ?? 0) > 0 && (
        <button className="btn" onClick={() => go({ name: 'reading', unitId })}>
          <Icon name="article" size={18} /> 整篇閱讀測驗{best(data.reading)}
        </button>
      )}
      <div className="row gap">
        <button className="btn grow" onClick={() => go({ name: 'exam', unitId })}>
          <Icon name="flag" size={18} /> 考試重點 {officialItems(unit).length}
        </button>
        <button className="btn grow" onClick={() => go({ name: 'hard', unitId })}>
          <Icon name="refresh" size={18} /> 生難字 {data.hard}
        </button>
      </div>
      <VerseLine at="unit" />
    </div>
  )
}
