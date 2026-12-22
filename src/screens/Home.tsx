import { useLiveQuery } from 'dexie-react-hooks'
import { useApp } from '../App'
import { activeUnits, challengeKey, dailyDone, db, getKv, getRewardsConfig, readingKey, type ChallengeBest } from '../lib/db'
import { categoryOf, isChallenge, officialItems, paragraphName, sortUnits } from '../lib/content'
import { getStats, goalProgress } from '../lib/progress'
import { dueCards, HARD_PREFIX } from '../lib/srs'
import { CATEGORIES, type UnitCategory } from '../lib/types'
import { Bar, CategoryIcon, Icon } from '../ui'

export default function Home() {
  const { settings, go } = useApp()
  const units = useLiveQuery(() => activeUnits().then(sortUnits))
  const done = useLiveQuery(() => db.paragraphs.toArray().then(r => new Set(r.map(p => p.id))))
  const archived = useLiveQuery(() => db.units.filter(u => !!u.archivedAt).count())
  const dueCount = useLiveQuery(() => dueCards().then(c => c.length))
  const stats = useLiveQuery(getStats)
  const articleBest = useLiveQuery(async () => new Map(await Promise.all((units ?? [])
    .map(async u => [u.id, await getKv<ChallengeBest | null>(readingKey(u.id), null)] as const))), [units])
  const best = useLiveQuery(async () => new Map(await Promise.all((units ?? []).filter(u => isChallenge(u.data))
    .map(async u => [u.id, await getKv<ChallengeBest | null>(challengeKey(u.id), null)] as const))), [units])
  const daily = useLiveQuery(async () => ({ words: await dailyDone('words'), grammar: await dailyDone('grammar') }))
  const hard = useLiveQuery(() => db.kv.where('key').startsWith(HARD_PREFIX).toArray()
    .then(rows => new Map(rows.map(r => [r.key.slice(HARD_PREFIX.length), (r.value as string[]).length]))))
  const nextReward = useLiveQuery(async () => {
    const [config, earned, s] = await Promise.all([getRewardsConfig(), db.earned.toArray(), getStats()])
    const have = new Set(earned.map(e => e.rewardId))
    return config.rewards
      .filter(r => !have.has(r.id))
      .map(r => ({ r, p: goalProgress(r.goal, s) }))
      .sort((a, b) => b.p.value - a.p.value)[0]
  })

  if (!units || !done) return null

  if (units.length === 0) {
    return (
      <div className="stack">
        <h1 className="title">Joyful Harvest</h1>
        <div className="card center">
          <Icon name="sprout" size={32} />
          <p>{archived ? '單元都封存了。到「設定」取消封存，或匯入老師傳來的新單元。' : '還沒有課程。請老師傳單元檔案給你，再到「設定」匯入。'}</p>
          <button className="btn" onClick={() => go({ name: 'settings' })}>前往設定</button>
        </div>
      </div>
    )
  }

  const groups = (Object.keys(CATEGORIES) as UnitCategory[])
    .map(c => ({ category: c, units: units.filter(u => categoryOf(u.data) === c) }))
    .filter(g => g.units.length > 0)

  return (
    <div className="stack">
      <div className="row">
        <div>
          <div className="muted small">{greeting()}{settings.name ? `，${settings.name}` : ''}</div>
          <h1 className="title">Joyful Harvest</h1>
        </div>
        <div className="row gap">
          <span className="streak"><Icon name="flame" size={18} /> {stats?.streak ?? 0} 天</span>
          <button className="icon-btn" aria-label="設定" onClick={() => go({ name: 'settings' })}><Icon name="sliders" /></button>
        </div>
      </div>

      <div className="grid2">
        <button className="tile" onClick={() => go({ name: 'dailyWords' })}>
          <Icon name="sun" />
          <span className="tile-title">每日單字</span>
          <span className="muted small">{daily?.words ? '今天做過了 ✓' : dueCount ? `${dueCount} 個該複習了` : '隨機 12 個單字'}</span>
        </button>
        <button className="tile" onClick={() => go({ name: 'dailyGrammar' })}>
          <Icon name="list" />
          <span className="tile-title">每日文法</span>
          <span className="muted small">{daily?.grammar ? '今天做過了 ✓' : '12 題文法選擇'}</span>
        </button>
        <button className="tile" onClick={() => go({ name: 'exam' })}>
          <Icon name="flag" />
          <span className="tile-title">單字總複習</span>
          <span className="muted small">勾選課文範圍</span>
        </button>
        <button className="tile" onClick={() => go({ name: 'grammarReview' })}>
          <Icon name="pencil" />
          <span className="tile-title">文法總複習</span>
          <span className="muted small">說明 + 練習題</span>
        </button>
        <button className="tile" onClick={() => go({ name: 'reading' })}>
          <Icon name="article" />
          <span className="tile-title">閱讀練習</span>
          <span className="muted small">雜誌文章閱讀測驗</span>
        </button>
        <button className="tile" onClick={() => go({ name: 'mock' })}>
          <Icon name="clock" />
          <span className="tile-title">模擬小考</span>
          <span className="muted small">20–40 分鐘</span>
        </button>
      </div>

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

      {groups.map(g => (
        <div key={g.category} className="stack">
          <div className="section-title">{CATEGORIES[g.category]}</div>
          {g.units.map(u => (
            <div key={u.id} className="card">
              <div className="row">
                <span className="unit-head">
                  <CategoryIcon category={g.category} />
                  <span className="tile-title">{u.data.title} {u.data.titleZh}</span>
                  {isChallenge(u.data) && <span className="kind kind-challenge">挑戰</span>}
                </span>
                <span className="muted small nowrap">{u.data.paragraphs.filter(p => done.has(p.id)).length} / {u.data.paragraphs.length}</span>
              </div>
              {isChallenge(u.data) && (
                <button className="btn primary small-btn" onClick={() => go({ name: 'challenge', unitId: u.id })}>
                  <Icon name="star" size={16} /> 直接挑戰{best?.get(u.id) ? ` · 最佳 ${best.get(u.id)!.best}/${best.get(u.id)!.total}` : ''}
                </button>
              )}
              <div className="stamps">
                {u.data.paragraphs.map((p, i) => (
                  <button key={p.id} className={done.has(p.id) ? 'stamp on' : 'stamp'} aria-label={paragraphName(p, i)}
                    onClick={() => go({ name: 'session', unitId: u.id, paragraphId: p.id })}>
                    {done.has(p.id) ? <Icon name="leaf" size={16} /> : i + 1}
                  </button>
                ))}
              </div>
              {g.category === 'magazine' && (u.data.reading?.length ?? 0) > 0 && (
                <button className="btn small-btn" onClick={() => go({ name: 'reading', unitId: u.id })}>
                  <Icon name="article" size={16} /> 整篇閱讀測驗{articleBest?.get(u.id) ? ` · 最佳 ${articleBest.get(u.id)!.best}/${articleBest.get(u.id)!.total}` : ''}
                </button>
              )}
              <div className="row gap">
                <button className="btn small-btn grow" onClick={() => go({ name: 'exam', unitId: u.id })}>
                  <Icon name="flag" size={16} /> 考試重點 {officialItems(u.data).length}
                </button>
                <button className="btn small-btn grow" onClick={() => go({ name: 'hard', unitId: u.id })}>
                  <Icon name="refresh" size={16} /> 生難字 {hard?.get(u.id) ?? 0}
                </button>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function greeting() {
  const h = new Date().getHours()
  return h < 11 ? '早安' : h < 18 ? '午安' : '晚安'
}
