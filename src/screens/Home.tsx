import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useLayoutEffect, useState } from 'react'
import { useApp, type Tab } from '../App'
import { activeUnits, dailyDone, db, getRewardsConfig } from '../lib/db'
import { categoryOf, isChallenge, sortUnits } from '../lib/content'
import { getStats, goalProgress } from '../lib/progress'
import { dueCards } from '../lib/srs'
import { CATEGORIES, type UnitCategory } from '../lib/types'
import type { StoredUnit } from '../lib/db'
import { Bar, CategoryIcon, Icon } from '../ui'
import { PraiseLines, VerseLine } from './Praise'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'today', label: '每天', icon: 'sun' },
  { id: 'units', label: '課程', icon: 'book' },
  { id: 'tests', label: '測驗', icon: 'clock' },
]

/** Which list 課程 shows and how far down she was, kept while she is inside a unit. */
let shownCategory: UnitCategory = 'textbook'
let unitsScroll = 0

/** Three pages by when she needs them: 每天 (daily practice), 課程 (the lessons), 測驗 (review before a test). */
export default function Home({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const { go } = useApp()
  const units = useLiveQuery(() => activeUnits().then(sortUnits))
  const archived = useLiveQuery(() => db.units.filter(u => !!u.archivedAt).count())

  if (!units) return null

  if (units.length === 0) {
    return (
      <div className="stack">
        <h1 className="title">Joyful Harvest</h1>
        <div className="card center">
          <Icon name="book" size={32} />
          <p>{archived ? '單元都封存了。到「設定」取消封存或匯入新單元。' : '還沒有課程。到「設定」匯入老師傳來的檔案。'}</p>
          <button className="btn" onClick={() => go({ name: 'settings' })}>前往設定</button>
        </div>
        <VerseLine at="empty" />
      </div>
    )
  }

  return (
    <div className="stack with-tabs">
      {tab === 'today' && <Today />}
      {tab === 'units' && <Units units={units} />}
      {tab === 'tests' && <Tests />}
      <nav className="tabs" aria-label="主選單">
        {TABS.map(t => (
          <button key={t.id} className={t.id === tab ? 'tab on' : 'tab'} aria-current={t.id === tab ? 'page' : undefined}
            onClick={() => { setTab(t.id); window.scrollTo(0, 0) }}>
            <Icon name={t.icon} size={22} />{t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}

function Header({ title, over, streak }: { title: string; over?: string; streak?: number }) {
  const { go } = useApp()
  return (
    <div className="row">
      <div>
        {over && <div className="muted small">{over}</div>}
        <h1 className="title">{title}</h1>
      </div>
      <div className="row gap">
        {streak !== undefined && <span className="streak"><Icon name="flame" size={18} /> {streak} 天</span>}
        <button className="icon-btn" aria-label="設定" onClick={() => go({ name: 'settings' })}><Icon name="sliders" /></button>
      </div>
    </div>
  )
}

function Today() {
  const { settings, go } = useApp()
  const dueCount = useLiveQuery(() => dueCards().then(c => c.length))
  const stats = useLiveQuery(getStats)
  const daily = useLiveQuery(async () => ({ words: await dailyDone('words'), grammar: await dailyDone('grammar'), speed: await dailyDone('speed') }))
  const nextReward = useLiveQuery(async () => {
    const [config, earned, s] = await Promise.all([getRewardsConfig(), db.earned.toArray(), getStats()])
    const have = new Set(earned.map(e => e.rewardId))
    return config.rewards
      .filter(r => !have.has(r.id))
      .map(r => ({ r, p: goalProgress(r.goal, s) }))
      .sort((a, b) => b.p.value - a.p.value)[0]
  })

  return (
    <>
      <Header title="Joyful Harvest" over={`${greeting()}${settings.name ? `，${settings.name}` : ''}`} streak={stats?.streak ?? 0} />
      <VerseLine at="home" />
      <PraiseLines />
      <BigRow icon="sun" title="每日單字" done={!!daily?.words} onClick={() => go({ name: 'dailyWords' })}
        note={daily?.words ? '今天做過了 ✓' : dueCount ? `${dueCount} 個該複習了` : '12 個單字'} />
      <BigRow icon="list" title="每日文法" done={!!daily?.grammar} onClick={() => go({ name: 'dailyGrammar' })}
        note={daily?.grammar ? '今天做過了 ✓' : '12 題'} />
      <BigRow icon="clock" title="每日快讀" beta done={!!daily?.speed} onClick={() => go({ name: 'speed' })}
        note={daily?.speed ? '今天做過了 ✓' : '5 分鐘'} />
      {nextReward && (
        <button className="card row-card" onClick={() => go({ name: 'rewards' })}>
          <span className="reward-dot"><Icon name={nextReward.r.icon} /></span>
          <span className="grow">
            <span className="tile-title">{nextReward.r.title}</span>
            <Bar value={nextReward.p.value} />
          </span>
          <span className="muted small">{nextReward.p.label}</span>
        </button>
      )}
    </>
  )
}

function Tests() {
  const { go } = useApp()
  return (
    <>
      <Header title="測驗" />
      <VerseLine at="tests" />
      <BigRow icon="flag" title="單字總複習" onClick={() => go({ name: 'exam' })} />
      <BigRow icon="pencil" title="文法總複習" onClick={() => go({ name: 'grammarReview' })} />
      <BigRow icon="clock" title="模擬小考" onClick={() => go({ name: 'mock' })} />
    </>
  )
}

function BigRow({ icon, title, note, beta, done, onClick }: { icon: string; title: string; beta?: boolean; note?: string; done?: boolean; onClick: () => void }) {
  return (
    <button className="card row-card big-row" onClick={onClick}>
      <span className={done ? 'big-dot on' : 'big-dot'}><Icon name={done ? 'check' : icon} size={24} /></span>
      <span className="grow"><span className="h2">{title}</span>{beta && <span className="beta">beta</span>}</span>
      {note && <span className="muted small">{note}</span>}
    </button>
  )
}

/** One line per unit; everything about it is on its own page. */
function Units({ units }: { units: StoredUnit[] }) {
  const { go } = useApp()
  const done = useLiveQuery(() => db.paragraphs.toArray().then(r => new Set(r.map(p => p.id))))
  const have = (Object.keys(CATEGORIES) as UnitCategory[]).filter(c => units.some(u => categoryOf(u.data) === c))
  const [picked, setPicked] = useState(shownCategory)
  const shown = have.includes(picked) ? picked : have[0]
  useEffect(() => { shownCategory = shown }, [shown])
  useLayoutEffect(() => { if (done) window.scrollTo(0, unitsScroll) }, [done === undefined]) // eslint-disable-line

  return (
    <>
      <Header title="課程" />
      {have.length > 1 && (
        <div className="seg wide" role="radiogroup" aria-label="課程種類">
          {have.map(c => (
            <button key={c} role="radio" aria-checked={c === shown} className={c === shown ? 'on' : ''}
              onClick={() => { setPicked(c); unitsScroll = 0; window.scrollTo(0, 0) }}>{CATEGORIES[c]}</button>
          ))}
        </div>
      )}
      <div className="card list">
        {units.filter(u => categoryOf(u.data) === shown).map(u => {
          const total = u.data.paragraphs.length
          const n = u.data.paragraphs.filter(p => done?.has(p.id)).length
          return (
            <button key={u.id} className="list-row link-row unit-row"
              onClick={() => { unitsScroll = window.scrollY; go({ name: 'unit', unitId: u.id }) }}>
              <CategoryIcon category={shown} />
              <span className="grow">
                <span className="tile-title one-line">{u.data.title}</span>
                {u.data.titleZh && <span className="muted small one-line">{u.data.titleZh}</span>}
              </span>
              {isChallenge(u.data) && <span className="kind kind-challenge">挑戰</span>}
              <span className="muted small nowrap">{n > 0 && n === total ? <Icon name="check" size={18} /> : `${n} / ${total}`}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}

function greeting() {
  const h = new Date().getHours()
  return h < 11 ? '早安' : h < 18 ? '午安' : '晚安'
}
