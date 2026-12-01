import type { StoredUnit } from '../lib/db'
import { categoryOf } from '../lib/content'
import { CATEGORIES, type Unit, type UnitCategory } from '../lib/types'
import { CategoryIcon } from '../ui'

/** Tick units for a range (exam review, 測驗), grouped 課文 / 課外閱讀, with a 全選 per group. */
export default function UnitPicker({ units, picked, setPicked, count }: {
  units: StoredUnit[]
  picked: Set<string>
  setPicked: (f: (prev: Set<string>) => Set<string>) => void
  /** What each row counts, e.g. "12 項". */
  count: (unit: Unit) => string
}) {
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

  return (
    <>
      {groups.map(g => {
        const ids = g.units.map(u => u.id)
        const n = ids.filter(id => picked.has(id)).length
        return (
          <div key={g.category} className="stack">
            <div className="row">
              <span className="unit-head">
                <CategoryIcon category={g.category} />
                <span className="section-title">{CATEGORIES[g.category]} · 已選 {n} / {ids.length}</span>
              </span>
              <button className="btn small-btn" onClick={() => toggleGroup(ids)}>
                {n === ids.length ? '取消全選' : `全選${CATEGORIES[g.category]}`}
              </button>
            </div>
            <div className="card list">
              {g.units.map(u => (
                <label key={u.id} className="list-row">
                  <input type="checkbox" className="check" checked={picked.has(u.id)} onChange={() => toggle(u.id)} />
                  <span className="grow tile-title">{u.data.title}</span>
                  <span className="muted small">{count(u.data)}</span>
                </label>
              ))}
            </div>
          </div>
        )
      })}
      {picked.size > 0 && (
        <button className="btn small-btn ghost" onClick={() => setPicked(() => new Set())}>全部清除</button>
      )}
    </>
  )
}
