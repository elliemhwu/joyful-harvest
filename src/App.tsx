import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, getSettings, requestPersistence, updateSettings, type Settings } from './lib/db'
import { checkRewards } from './lib/progress'
import { trackStudyTime } from './lib/studyTime'
import { applyTheme } from './lib/themes'
import type { Reward } from './lib/types'
import { Icon } from './ui'
import Home from './screens/Home'
import UnitPage from './screens/UnitPage'
import Session from './screens/Session'
import Exam, { HardReview } from './screens/Exam'
import Rewards from './screens/Rewards'
import SettingsScreen from './screens/Settings'
import { DailyGrammar, DailyWords } from './screens/Daily'
import SpeedReading from './screens/SpeedReading'
import { GrammarReview } from './screens/Grammar'
import Challenge from './screens/Challenge'
import MockExam from './screens/MockExam'
import ReadingPractice from './screens/ReadingPractice'

/** The three pages of the home screen. */
export type Tab = 'today' | 'units' | 'tests'

export type Route =
  | { name: 'home' }
  | { name: 'unit'; unitId: string }
  | { name: 'session'; unitId: string; paragraphId: string; step?: 'read' }
  | { name: 'dailyWords' }
  | { name: 'dailyGrammar' }
  | { name: 'speed' }
  | { name: 'grammarReview' }
  | { name: 'reading'; unitId: string }
  | { name: 'mock' }
  | { name: 'challenge'; unitId: string }
  | { name: 'exam'; unitId?: string }
  | { name: 'hard'; unitId: string }
  | { name: 'rewards' }
  | { name: 'settings' }

interface AppCtx {
  settings: Settings
  saveSettings: (patch: Partial<Settings>) => Promise<void>
  go: (route: Route) => void
  /** Re-check the tutor's reward goals and celebrate anything new. */
  refreshRewards: () => Promise<void>
}

const Ctx = createContext<AppCtx>(null!)
export const useApp = () => useContext(Ctx)

export default function App() {
  const [route, setRoute] = useState<Route>({ name: 'home' })
  const [tab, setTab] = useState<Tab>('today')
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [celebrate, setCelebrate] = useState<Reward[]>([])

  const refreshRewards = useCallback(async () => {
    const fresh = await checkRewards()
    if (fresh.length) setCelebrate(fresh)
  }, [])

  useEffect(() => {
    requestPersistence()
    getSettings().then(s => { setSettings(s); applyTheme(s.theme) })
    refreshRewards()
  }, [refreshRewards])

  const studying = !['home', 'unit', 'settings', 'rewards'].includes(route.name)
  useEffect(() => (studying ? trackStudyTime() : undefined), [studying])

  const saveSettings = async (patch: Partial<Settings>) => {
    await updateSettings(patch)
    const next = { ...settings, ...patch }
    setSettings(next)
    if (patch.theme) applyTheme(patch.theme)
  }

  const go = (r: Route) => {
    if (r.name === 'unit') setTab('units')
    setRoute(r)
    window.scrollTo(0, 0)
  }

  return (
    <Ctx.Provider value={{ settings, saveSettings, go, refreshRewards }}>
      <main className="app">
        {route.name === 'home' && <Home tab={tab} setTab={setTab} />}
        {route.name === 'unit' && <UnitPage unitId={route.unitId} />}
        {route.name === 'session' && <Session unitId={route.unitId} paragraphId={route.paragraphId} start={route.step} />}
        {route.name === 'dailyWords' && <DailyWords />}
        {route.name === 'dailyGrammar' && <DailyGrammar />}
        {route.name === 'speed' && <SpeedReading />}
        {route.name === 'grammarReview' && <GrammarReview />}
        {route.name === 'reading' && <ReadingPractice unitId={route.unitId} />}
        {route.name === 'mock' && <MockExam />}
        {route.name === 'challenge' && <Challenge key={route.unitId} unitId={route.unitId} />}
        {route.name === 'exam' && <Exam unitId={route.unitId} />}
        {route.name === 'hard' && <HardReview unitId={route.unitId} />}
        {route.name === 'rewards' && <Rewards />}
        {route.name === 'settings' && <SettingsScreen />}
      </main>
      {celebrate.length > 0 && (
        <div className="overlay" onClick={() => setCelebrate([])}>
          <div className="sheet celebrate" onClick={e => e.stopPropagation()}>
            <div className="muted small">太棒了！你得到獎勵了</div>
            {celebrate.map(r => (
              <div key={r.id} className={r.kind === 'tutor' ? 'coupon' : 'coupon theme'}>
                <span className="coupon-icon"><Icon name={r.icon} size={28} /></span>
                <div className="coupon-title">{r.title}</div>
                {r.note && <div className="muted small">{r.note}</div>}
                {r.kind === 'theme' && <div className="muted small">到「設定」換上新主題</div>}
              </div>
            ))}
            <button className="btn primary" onClick={() => { setCelebrate([]); go({ name: 'rewards' }) }}>看我的獎勵</button>
          </div>
        </div>
      )}
    </Ctx.Provider>
  )
}
