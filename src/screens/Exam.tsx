import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { useApp } from '../App'
import { db } from '../lib/db'
import { categoryOf, itemMap, itemTitle, officialItems, sortUnits, termSpeech } from '../lib/content'
import { speak } from '../lib/speech'
import { hardItems } from '../lib/srs'
import { CATEGORIES, type StudyItem, type UnitCategory } from '../lib/types'
import { CategoryIcon, Icon, TopBar } from '../ui'
import Flashcards, { type DeckCard } from './Flashcards'

/** Before the exam: the textbook's official words, phrases, and grammar, for one unit or several at once. */
export default function Exam({ unitId }: { unitId?: string }) {
  const { go } = useApp()
  const units = useLiveQuery(() => db.units.toArray().then(sortUnits))
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [cards, setCards] = useState<DeckCard[] | null>(null)

  if (!units) return null

  if (unitId) {
    const unit = units.find(u => u.id === unitId)?.data
    if (!unit) return null
    return (
      <UnitDeck cards={officialItems(unit).map(item => ({ item, unitId }))} onBack={() => go({ name: 'home' })}
        title={`${unit.title} · 官方重點`} doneText="整個單元複習完了！" />
    )
  }

  if (cards) {
    return (
      <UnitDeck cards={cards} onBack={() => setCards(null)}
        title={`單字總複習 · ${picked.size} 個單元`} doneText="選的範圍都複習完了！" />
    )
  }

  const toggle = (id: string) => setPicked(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  // A group header ticks or clears that whole group and leaves the other group as it is.
  const toggleGroup = (ids: string[]) => setPicked(prev => {
    const next = new Set(prev)
    const all = ids.every(id => next.has(id))
    ids.forEach(id => all ? next.delete(id) : next.add(id))
    return next
  })
  const groups = (Object.keys(CATEGORIES) as UnitCategory[])
    .map(c => ({ category: c, units: units.filter(u => categoryOf(u.data) === c) }))
    .filter(g => g.units.length > 0)
  const start = () => {
    // The same word can be official in two units; review it once.
    const seen = new Set<string>()
    const all = units.filter(u => picked.has(u.id)).flatMap(u => officialItems(u.data).map(item => ({ item, unitId: u.id })))
      .filter(c => {
        const key = `${c.item.kind}:${itemTitle(c.item).toLowerCase()}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
    setCards(shuffle(all))
  }
  const total = units.filter(u => picked.has(u.id)).reduce((n, u) => n + officialItems(u.data).length, 0)

  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'home' })} title="單字總複習 Exam review" />
      <div className="muted small">勾選考試範圍，一次複習裡面所有的官方單字、片語和句型。</div>
      {groups.map(g => {
        const ids = g.units.map(u => u.id)
        const count = ids.filter(id => picked.has(id)).length
        return (
          <div key={g.category} className="stack">
            <div className="row">
              <span className="unit-head">
                <CategoryIcon category={g.category} />
                <span className="section-title">{CATEGORIES[g.category]} · 已選 {count} / {ids.length}</span>
              </span>
              <button className="btn small-btn" onClick={() => toggleGroup(ids)}>
                {count === ids.length ? '取消全選' : `全選${CATEGORIES[g.category]}`}
              </button>
            </div>
            <div className="card list">
              {g.units.map(u => (
                <label key={u.id} className="list-row">
                  <input type="checkbox" className="check" checked={picked.has(u.id)} onChange={() => toggle(u.id)} />
                  <span className="grow tile-title">{u.data.title}</span>
                  <span className="muted small">{officialItems(u.data).length} 項</span>
                </label>
              ))}
            </div>
          </div>
        )
      })}
      {picked.size > 0 && (
        <button className="btn small-btn ghost" onClick={() => setPicked(new Set())}>全部清除</button>
      )}
      <button className="btn primary" disabled={picked.size === 0} onClick={start}>
        開始總複習（{picked.size} 個單元 · {total} 項）
      </button>
    </div>
  )
}

function shuffle<T>(list: T[]) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]]
  }
  return out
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
    <UnitDeck cards={data.items.map(item => ({ item, unitId }))} onBack={() => go({ name: 'home' })}
      title={`${data.unit.title} · 有點難`}
      doneText={data.items.length ? `還有 ${data.items.length} 張有點難，下次再來。` : '有點難的卡片都記住了！'}
      empty={<>
        <div className="h2">沒有有點難的卡片</div>
        <div className="muted small">背單字卡時按 ☆，或是左滑「還在學習」過的卡片，會放到這裡集中複習。下次一次就右滑「知道了」，就會離開。</div>
      </>} />
  )
}

function UnitDeck({ cards, title, doneText, empty, onBack }: {
  cards: DeckCard[]; title: string; doneText: string; empty?: ReactNode; onBack: () => void
}) {
  const { refreshRewards } = useApp()
  const [drill, setDrill] = useState<DeckCard[] | null>(null)
  const [finished, setFinished] = useState(false)

  return (
    <div className="stack">
      <TopBar onBack={onBack} title={title} />
      {drill && !finished ? (
        <Flashcards cards={drill} onDone={() => { setFinished(true); refreshRewards() }} />
      ) : cards.length === 0 && !finished ? (
        <div className="card center"><Icon name="sprout" size={32} />{empty}</div>
      ) : (
        <>
          {finished && <div className="feedback right">{doneText}</div>}
          {cards.length > 0 && (
            <button className="btn primary" onClick={() => { setFinished(false); setDrill(cards) }}>
              開始複習（{cards.length} 張）
            </button>
          )}
          <div className="card list">
            {cards.map(({ item, unitId }) => (
              <div key={`${unitId}:${item.id}`} className="list-row">
                <span className={`kind kind-${item.kind}`}>{item.kind === 'grammar' ? '文法' : item.kind === 'phrase' ? '片語' : '單字'}</span>
                <span className="grow">
                  <span className="tile-title">{itemTitle(item)}</span>
                  <span className="muted small"> {item.zh}</span>
                </span>
                {item.kind !== 'grammar' && (
                  <button className="icon-btn" aria-label="發音" onClick={() => speak(termSpeech(item.text))}><Icon name="volume" size={18} /></button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
