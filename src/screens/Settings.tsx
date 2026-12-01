import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useApp } from '../App'
import { db, getRewardsConfig } from '../lib/db'
import { LEVELS, sortUnits } from '../lib/content'
import { goalText } from '../lib/progress'
import { importFile, removeUnit } from '../lib/sync'
import { THEMES } from '../lib/themes'
import { Icon, TopBar } from '../ui'
import VoicePicker from './VoicePicker'

export default function Settings() {
  const { settings, saveSettings, go, refreshRewards } = useApp()
  const [status, setStatus] = useState('')
  const [name, setName] = useState(settings.name)
  const units = useLiveQuery(() => db.units.toArray().then(sortUnits))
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
          <span className="tile-title">我的單元</span>
          {units.map(u => (
            <div key={u.id} className="row gap">
              <span className="grow">{u.data.title} <span className="muted small">{u.data.titleZh}</span></span>
              <button className="btn small-btn" onClick={async () => {
                if (!confirm(`移除「${u.data.title}」？這個單元的學習紀錄也會一起刪除。`)) return
                await removeUnit(u.id)
                setStatus(`已移除：${u.data.title}`)
              }}>移除</button>
            </div>
          ))}
        </div>
      )}

      <div className="muted small center">Joyful Harvest 歡呼收割 · 流淚撒種的，必歡呼收割</div>
    </div>
  )
}
