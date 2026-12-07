import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useApp } from '../App'
import { db, getRewardsConfig } from '../lib/db'
import { LEVELS, sortUnits } from '../lib/content'
import { goalText } from '../lib/progress'
import { importFile, removeUnits, setArchived } from '../lib/sync'
import { THEMES } from '../lib/themes'
import { Icon, TopBar } from '../ui'
import VoicePicker from './VoicePicker'

export default function Settings() {
  const { settings, saveSettings, go, refreshRewards } = useApp()
  const [status, setStatus] = useState('')
  const [name, setName] = useState(settings.name)
  const units = useLiveQuery(() => db.units.toArray().then(sortUnits))
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const pickedUnits = (units ?? []).filter(u => picked.has(u.id))

  const togglePick = (id: string) => setPicked(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  const archive = async (on: boolean) => {
    const targets = pickedUnits.filter(u => !u.archivedAt === on)
    await setArchived(targets.map(u => u.id), on)
    setNote(`${on ? '已封存' : '已取消封存'}：${targets.map(u => u.data.title).join('、')}`)
    setPicked(new Set())
  }

  const remove = async () => {
    const names = pickedUnits.map(u => u.data.title).join('、')
    if (!confirm(`刪除 ${pickedUnits.length} 個單元？\n${names}\n\n學習紀錄也會一起刪除，不能復原。只想收起來的話，請用「封存」。`)) return
    await removeUnits(pickedUnits.map(u => u.id))
    setNote(`已刪除：${names}`)
    setPicked(new Set())
  }
  const unlocks = useLiveQuery(async () => {
    const [config, earned] = await Promise.all([getRewardsConfig(), db.earned.toArray()])
    const have = new Set(earned.map(e => e.rewardId))
    return new Map(config.rewards.filter(r => r.kind === 'theme' && r.themeId)
      .map(r => [r.themeId!, { unlocked: have.has(r.id), goal: goalText(r.goal) }]))
  })

  const onImport = async (file?: File) => {
    if (!file) return
    try {
      setStatus(await importFile(file))
      await refreshRewards()
    } catch (e) {
      setStatus(e instanceof Error ? e.message : '匯入失敗')
    }
  }

  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'home' })} title="設定 Settings" />

      <div className="card stack tight">
        <label className="tile-title" htmlFor="name">你的名字</label>
        <input id="name" className="input" value={name} placeholder="Mei"
          onChange={e => setName(e.target.value)} onBlur={() => saveSettings({ name: name.trim() })} />
      </div>

      <div className="card stack tight">
        <div className="row">
          <span className="tile-title">單字程度</span>
          <span className="muted small">Level {settings.level} · {LEVELS[settings.level]}</span>
        </div>
        <input type="range" min={1} max={6} step={1} value={settings.level}
          onChange={e => saveSettings({ level: Number(e.target.value) })} />
        <div className="muted small">閱讀時，只標出比這個程度難的單字。文法和課本重點一定會標。</div>
      </div>

      <div className="card stack tight">
        <span className="tile-title">朗讀聲音</span>
        <VoicePicker />
      </div>

      <div className="card stack tight">
        <span className="tile-title">主題</span>
        <div className="themes">
          {THEMES.map(t => {
            const lock = t.id === 'matcha' ? null : unlocks?.get(t.id)
            const locked = t.id !== 'matcha' && !lock?.unlocked
            return (
              <button key={t.id} disabled={locked}
                className={`theme-swatch ${settings.theme === t.id ? 'on' : ''}`}
                onClick={() => saveSettings({ theme: t.id })}>
                <span className="swatch" style={{ background: t.tokens.bg, borderColor: t.tokens.border }}>
                  <span style={{ background: t.tokens.accent }} />
                </span>
                <span className="tile-title">{t.name}</span>
                {locked && <span className="muted small"><Icon name="lock" size={12} /> {lock?.goal ?? '尚未開放'}</span>}
              </button>
            )
          })}
        </div>
      </div>

      <div className="card stack tight">
        <span className="tile-title">更新課程</span>
        <div className="muted small">匯入老師傳來的單元或獎勵檔案（LINE、AirDrop）。同一個單元匯入新版，會直接更新。</div>
        <div className="row gap">
          <label className="btn grow">
            <Icon name="upload" size={18} /> 匯入檔案
            <input type="file" accept=".json,application/json" hidden onChange={e => onImport(e.target.files?.[0])} />
          </label>
        </div>
        {status && <div className="feedback">{status}</div>}
      </div>

      {units && units.length > 0 && (
        <div className="card stack tight">
          <div className="row">
            <span className="tile-title grow">我的單元</span>
            <button className="btn small-btn" onClick={() => { setEditing(!editing); setPicked(new Set()); setNote('') }}>
              {editing ? '完成' : '編輯'}
            </button>
          </div>
          {editing && (
            <label className="row gap small pick-row">
              <input type="checkbox" checked={picked.size === units.length}
                onChange={e => setPicked(new Set(e.target.checked ? units.map(u => u.id) : []))} />
              全選
            </label>
          )}
          {units.map(u => {
            const title = <>
              {u.data.title} <span className="muted small">{u.data.titleZh}</span>
              {u.archivedAt && <span className="tag">已封存</span>}
            </>
            return editing ? (
              <label key={u.id} className="row gap pick-row unit-pick">
                <input type="checkbox" checked={picked.has(u.id)} onChange={() => togglePick(u.id)} />
                <span className="grow">{title}</span>
              </label>
            ) : (
              <div key={u.id} className={`row gap ${u.archivedAt ? 'muted' : ''}`}><span className="grow">{title}</span></div>
            )
          })}
          {editing && (
            <>
              <div className="row gap">
                {pickedUnits.some(u => !u.archivedAt) && (
                  <button className="btn grow" onClick={() => archive(true)}>封存（{pickedUnits.filter(u => !u.archivedAt).length}）</button>
                )}
                {pickedUnits.some(u => u.archivedAt) && (
                  <button className="btn grow" onClick={() => archive(false)}>取消封存（{pickedUnits.filter(u => u.archivedAt).length}）</button>
                )}
                <button className="btn grow danger" disabled={picked.size === 0} onClick={remove}>刪除{picked.size ? `（${picked.size}）` : ''}</button>
              </div>
              {note && <div className="feedback">{note}</div>}
              <div className="muted small">封存：從首頁、複習和測驗收起來，學習紀錄和連續天數都保留，隨時可以取消封存。刪除：單元和它的學習紀錄一起移除。</div>
            </>
          )}
        </div>
      )}

      <div className="muted small center">Joyful Harvest 歡呼收割 · 流淚撒種的，必歡呼收割</div>
    </div>
  )
}
