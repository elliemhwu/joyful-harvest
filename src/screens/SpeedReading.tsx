import { useEffect, useRef, useState } from 'react'
import { useApp } from '../App'
import { activeUnits, dailyDone, dailyKey, db, getKv, getSettings, setKv } from '../lib/db'
import { paragraphName } from '../lib/content'
import { pickParagraph, pickQuestions, READS, understood, wordCount, wordsPerMinute, type ChoiceQuestion, type SpeedRun } from '../lib/speed'
import type { Paragraph, Unit } from '../lib/types'
import { Icon, TopBar } from '../ui'
import Check from './Check'
import Done, { VerseLine } from './Praise'

const LOG_KEY = 'speed:runs'
const TITLE = <>每日快讀 <span className="beta">beta</span></>

interface Plan { unit: Unit; paragraph: Paragraph; index: number; questions: [ChoiceQuestion[], ChoiceQuestion[]]; runs: SpeedRun[] }

/** Without a paragraph to read: she has finished none yet ('none'), or only ones over her length setting ('long'). */
async function makePlan(): Promise<Plan | 'none' | 'long'> {
  const [units, done, runs, settings] = await Promise.all([
    activeUnits(), db.paragraphs.toArray().then(r => new Set(r.map(p => p.id))), getKv<SpeedRun[]>(LOG_KEY, []), getSettings(),
  ])
  const finished = units.flatMap(u => u.data.paragraphs.filter(p => done.has(p.id))
    .map(paragraph => ({ unitId: u.id, paragraph })))
  const pick = pickParagraph(finished, runs, settings.speedLength)
  const unit = units.find(u => u.id === pick?.unitId)?.data
  if (!pick || !unit) return finished.length ? 'long' : 'none'
  return { unit, paragraph: pick.paragraph, index: unit.paragraphs.indexOf(pick.paragraph), questions: pickQuestions(pick.paragraph), runs }
}

/** 每日快讀 (beta): one paragraph she has already studied, read three times against her own time. */
export default function SpeedReading() {
  const { go } = useApp()
  const [plan, setPlan] = useState<Plan | 'none' | 'long'>()
  const [round, setRound] = useState(0)
  useEffect(() => {
    let current = true
    makePlan().then(p => { if (current) setPlan(p) })
    return () => { current = false }
  }, [round])

  if (plan === undefined) return null
  if (typeof plan === 'object') return <Run key={round} plan={plan} onAgain={() => { setPlan(undefined); setRound(r => r + 1) }} />
  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'home' })} title={TITLE} />
      <div className="card center">
        <Icon name="book" size={32} />
        <div className="h2">{plan === 'long' ? '學完的段落都比「快讀長度」長' : '先學完一段課文，就可以開始快讀！'}</div>
        {plan === 'long' && <button className="btn primary" onClick={() => go({ name: 'settings' })}>調整快讀長度</button>}
        <VerseLine at="empty" />
      </div>
    </div>
  )
}

type Step = 'ready' | 'reading' | 'check' | 'done'

function Run({ plan, onAgain }: { plan: Plan; onAgain: () => void }) {
  const { go, refreshRewards } = useApp()
  const { unit, paragraph, questions } = plan
  const words = wordCount(paragraph)
  const [step, setStep] = useState<Step>('ready')
  const [wpm, setWpm] = useState<number[]>([])
  const [right, setRight] = useState(0)
  const [ok, setOk] = useState(true)
  const started = useRef(0)
  const read = wpm.length

  // Leaving the app in the middle would spoil the time: that reading starts over.
  useEffect(() => {
    if (step !== 'reading') return
    const hide = () => { if (document.visibilityState === 'hidden') setStep('ready') }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [step])

  const show = (s: Step) => { setStep(s); window.scrollTo(0, 0) }
  const start = () => { started.current = performance.now(); show('reading') }
  const finish = async (speeds: number[], correct: number) => {
    const good = understood(correct, questions[0].length + questions[1].length, speeds)
    setOk(good)
    const run: SpeedRun = { at: Date.now(), unitId: unit.id, paragraphId: paragraph.id, words, wpm: speeds, ok: good }
    await setKv(LOG_KEY, [...await getKv<SpeedRun[]>(LOG_KEY, []), run])
    await setKv(dailyKey('speed'), (await dailyDone('speed')) + 1)
    show('done')
    refreshRewards()
  }
  const stop = () => {
    const speeds = [...wpm, wordsPerMinute(words, performance.now() - started.current)]
    setWpm(speeds)
    if (speeds.length === 1 && questions[0].length) show('check')
    else if (speeds.length < READS) show('ready')
    else if (questions[1].length) show('check')
    else finish(speeds, right)
  }
  const checked = (n: number) => {
    setRight(right + n)
    if (read < READS) show('ready')
    else finish(wpm, right + n)
  }

  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'home' })} title={TITLE} />
      {step !== 'done' && (
        <div className="speed-dots" aria-label={`第 ${Math.min(read + 1, READS)} 次，共 ${READS} 次`}>
          {Array.from({ length: READS }, (_, i) => <span key={i} className={i < read ? 'on' : ''} />)}
        </div>
      )}

      {step === 'ready' && (
        <div className="card center done">
          <div className="muted small">{unit.title} · {paragraphName(paragraph, plan.index)} · {words} 個字</div>
          <div className="h2">{read === 0 ? '用平常的速度讀一次' : read === 1 ? '再讀一次，試著快一點點' : '最後一次，加油！'}</div>
          {read > 0 && <Speeds wpm={wpm} />}
          <button className="btn primary" onClick={start}><Icon name="play" size={18} /> 開始</button>
        </div>
      )}
      {step === 'reading' && (
        <>
          <div className="card reading">{paragraph.sentences.map(s => s.text).join(' ')}</div>
          <button className="btn primary" onClick={stop}>讀完了</button>
        </>
      )}
      {step === 'check' && <Check key={read} questions={questions[read === 1 ? 0 : 1]} onDone={checked} />}
      {step === 'done' && (
        <>
          <Done title={!ok ? '你好棒！完成了今天的快讀！' : wpm[READS - 1] > wpm[0]
            ? `你變快了！每分鐘多讀 ${wpm[READS - 1] - wpm[0]} 個字！` : '你好棒！讀完了三次！'}
            facts={`答對 ${right} / ${questions[0].length + questions[1].length}`}>
            <Speeds wpm={wpm} />
            {!ok && <div className="muted small">下次慢一點，讀懂最重要。</div>}
            <button className="btn primary" onClick={() => go({ name: 'home' })}>回首頁</button>
            <button className="btn" onClick={onAgain}>再讀一段</button>
          </Done>
          <History runs={plan.runs} now={ok ? wpm[0] : null} />
        </>
      )}
    </div>
  )
}

/** 第一次 82 · 第二次 95 · 第三次 104, as bars. */
function Speeds({ wpm }: { wpm: number[] }) {
  const max = Math.max(...wpm)
  return (
    <div className="speeds">
      {wpm.map((w, i) => (
        <div key={i} className="speed-line">
          <span className="muted small nowrap">第{'一二三'[i]}次</span>
          <span className="speed-bar"><span style={{ width: `${Math.round((w / max) * 100)}%` }} /></span>
          <b>{w}</b>
        </div>
      ))}
      <div className="muted small">每分鐘讀的字數</div>
    </div>
  )
}

/** Her first readings over the last days: the one that shows real progress, since the text is not fresh in mind. */
function History({ runs, now }: { runs: SpeedRun[]; now: number | null }) {
  const past = [...runs.filter(r => r.ok).map(r => r.wpm[0]), ...(now ? [now] : [])].slice(-10)
  if (past.length < 2) return null
  const max = Math.max(...past)
  return (
    <div className="card">
      <div className="tile-title">最近 {past.length} 次的第一次速度</div>
      <div className="speed-history" role="img" aria-label={past.join('、')}>
        {past.map((w, i) => (
          <span key={i} className={i === past.length - 1 ? 'now' : ''}><b>{w}</b><i style={{ height: `${Math.round((w / max) * 64)}px` }} /></span>
        ))}
      </div>
    </div>
  )
}
