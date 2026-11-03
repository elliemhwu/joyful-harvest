import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { useApp } from '../App'
import { db } from '../lib/db'
import { itemMap, itemTitle, officialItems, sortUnits } from '../lib/content'
import { speak } from '../lib/speech'
import { hardItems } from '../lib/srs'
import type { StudyItem } from '../lib/types'
import { Icon, TopBar } from '../ui'
import CardDeck from './CardDeck'

/** Before the exam: the textbook's official words, phrases, and grammar for a whole unit. */
export default function Exam({ unitId }: { unitId?: string }) {
  const { go } = useApp()
  const units = useLiveQuery(() => db.units.toArray().then(sortUnits))

  if (!units) return null

  if (!unitId) {
    return (
      <div className="stack">
        <TopBar onBack={() => go({ name: 'home' })} title="考前收割 Exam review" />
        {units.map(u => (
          <button key={u.id} className="card row-card" onClick={() => go({ name: 'exam', unitId: u.id })}>
            <Icon name="book" />
            <span className="grow tile-title">{u.data.title} {u.data.titleZh}</span>
            <span className="muted small">{officialItems(u.data).length} 項</span>
          </button>
        ))}
      </div>
    )
  }

  const unit = units.find(u => u.id === unitId)?.data
  if (!unit) return null
  return (
    <UnitDeck unitId={unitId} items={officialItems(unit)} onBack={() => go({ name: 'home' })}
      title={`${unit.title} · 官方重點`} doneText="整個單元複習完了！" />
  )
}

/** Every card marked 有點難 in one unit, reviewed together until they stick. */
export function HardReview({ unitId }: { unitId: string }) {
  const { go } = useApp()
  const data = useLiveQuery(async () => {
    const [stored, ids] = await Promise.all([db.units.get(unitId), hardItems(unitId)])
    if (!stored) return null
    const map = itemMap(stored.data)
    return { unit: stored.data, items: ids.map(id => map.get(id)).filter((i): i is StudyItem => !!i) }
  }, [unitId])

  if (!data) return null
  return (
    <UnitDeck unitId={unitId} items={data.items} onBack={() => go({ name: 'home' })}
      title={`${data.unit.title} · 有點難`}
      doneText={data.items.length ? `還有 ${data.items.length} 張有點難，下次再來。` : '有點難的卡片都記住了！'}
      empty={<>
        <div className="h2">沒有有點難的卡片</div>
        <div className="muted small">翻卡時選「有點難」，卡片就會放到這裡集中複習。選「記得」或「太簡單」就會離開。</div>
      </>} />
  )
}

function UnitDeck({ unitId, items, title, doneText, empty, onBack }: {
  unitId: string; items: StudyItem[]; title: string; doneText: string; empty?: ReactNode; onBack: () => void
}) {
  const { refreshRewards } = useApp()
  const [drill, setDrill] = useState<StudyItem[] | null>(null)
  const [finished, setFinished] = useState(false)

  return (
    <div className="stack">
      <TopBar onBack={onBack} title={title} />
      {drill && !finished ? (
        <CardDeck cards={drill.map(item => ({ item, unitId }))} onDone={() => { setFinished(true); refreshRewards() }} />
      ) : items.length === 0 && !finished ? (
        <div className="card center"><Icon name="sprout" size={32} />{empty}</div>
      ) : (
        <>
          {finished && <div className="feedback right">{doneText}</div>}
          {items.length > 0 && (
            <button className="btn primary" onClick={() => { setFinished(false); setDrill(items) }}>
              開始複習（{items.length} 張）
            </button>
          )}
          <div className="card list">
            {items.map(item => (
              <div key={item.id} className="list-row">
                <span className={`kind kind-${item.kind}`}>{item.kind === 'grammar' ? '文法' : item.kind === 'phrase' ? '片語' : '單字'}</span>
                <span className="grow">
                  <span className="tile-title">{itemTitle(item)}</span>
                  <span className="muted small"> {item.zh}</span>
                </span>
                {item.kind !== 'grammar' && (
                  <button className="icon-btn" aria-label="發音" onClick={() => speak(item.text)}><Icon name="volume" size={18} /></button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
