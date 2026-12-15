import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useApp } from '../App'
import { db, logActivity } from '../lib/db'
import { itemMap, paragraphName, pickQuiz } from '../lib/content'
import type { GrammarPoint, LexItem } from '../lib/types'
import { Icon, TopBar } from '../ui'
import Check from './Check'
import Flashcards from './Flashcards'
import { GrammarPractice } from './Grammar'
import ReadView from './ReadView'

type Step = 'learn' | 'grammar' | 'read' | 'check' | 'done'
const STEPS: { id: Step; label: string }[] = [
  { id: 'learn', label: '單字' }, { id: 'grammar', label: '文法' }, { id: 'read', label: '閱讀' }, { id: 'check', label: '檢測' },
]

/** A paragraph's day: words → grammar (explanation + drills) → read → self-check. Any order except 檢測. */
export default function Session({ unitId, paragraphId, start = 'learn' }: { unitId: string; paragraphId: string; start?: Step }) {
  const { go, refreshRewards } = useApp()
  const stored = useLiveQuery(() => db.units.get(unitId), [unitId])
  const [step, setStep] = useState<Step>(start)
  const [taps, setTaps] = useState(0)
  const [score, setScore] = useState<number | null>(null)

  const unit = stored?.data
  const index = unit?.paragraphs.findIndex(p => p.id === paragraphId) ?? -1
  const paragraph = unit?.paragraphs[index]
  const cards = useMemo(() => {
    if (!unit || !paragraph) return []
    const map = itemMap(unit)
    return paragraph.cards.map(id => map.get(id)).filter((i): i is LexItem => !!i && i.kind !== 'grammar').map(item => ({ item, unitId }))
  }, [unit, paragraph, unitId])
  const points = useMemo(() => {
    if (!unit || !paragraph) return []
    const map = itemMap(unit)
    return paragraph.cards.map(id => map.get(id)).filter((i): i is GrammarPoint => i?.kind === 'grammar').map(point => ({ unitId, point }))
  }, [unit, paragraph, unitId])
  const afterWords = () => setStep(points.length ? 'grammar' : 'read')
  // Picked once per session, so a pack update mid-session doesn't reshuffle the quiz.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const quiz = useMemo(() => pickQuiz(paragraph?.questions ?? []), [paragraph?.id])

  if (!unit || !paragraph) return null

  const finish = async (correct: number | null) => {
    setScore(correct)
    await db.paragraphs.put({ id: paragraph.id, unitId, completedAt: Date.now(), score: correct ?? undefined, taps })
    await logActivity('paragraphs')
    setStep('done')
    await refreshRewards()
  }

  const afterRead = (t: number) => {
    setTaps(t)
    if (quiz.length) setStep('check')
    else finish(null)
  }

  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'home' })} title={`${unit.title} · ${paragraphName(paragraph, index)}`} />
      {step !== 'done' && (
        <div className="steps">
          {/* 單字, 文法 and 閱讀 can be switched freely; 檢測 comes after reading. */}
          {STEPS.filter(s => s.id !== 'grammar' || points.length).map(s => s.id === 'check' || s.id === step
            ? <span key={s.id} className={s.id === step ? 'step on' : 'step'}>{s.label}</span>
            : <button key={s.id} className="step" onClick={() => setStep(s.id)}>{s.label}</button>)}
        </div>
      )}

      {step === 'learn' && (cards.length
        ? <>
          <Flashcards cards={cards} doneLabel={points.length ? '接著學文法' : '開始閱讀'} onDone={afterWords} />
          <button className="btn ghost small-btn skip-read" onClick={afterWords}>跳過單字卡 →</button>
        </>
        : <button className="btn primary" onClick={afterWords}>{points.length ? '開始學文法' : '開始閱讀'}</button>)}
      {step === 'grammar' && <GrammarPractice key={paragraph.id} points={points} onDone={() => setStep('read')} doneLabel="開始閱讀" />}
      {step === 'read' && <ReadView unit={unit} paragraph={paragraph} onDone={afterRead} />}
      {step === 'check' && <Check questions={quiz} onDone={finish} />}
      {step === 'done' && (
        <div className="card center done">
          <span className="big-stamp"><Icon name="leaf" size={40} /></span>
          <div className="h2">這一段的種子撒好了！</div>
          <div className="muted">
            {cards.length} 個單字{points.length > 0 && ` · ${points.length} 個文法`}
            {score !== null && ` · 答對 ${score} / ${quiz.length}`}
            {` · 點了 ${taps} 次提示`}
          </div>
          <p className="verse">流淚撒種的，必歡呼收割。<br /><span className="muted small">詩篇 126:5</span></p>
          <button className="btn primary" onClick={() => go({ name: 'home' })}>回首頁</button>
        </div>
      )}
    </div>
  )
}
