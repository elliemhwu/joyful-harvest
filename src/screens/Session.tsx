import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useApp } from '../App'
import { db, logActivity } from '../lib/db'
import { categoryOf, itemMap, paragraphName, paragraphWords, pickQuiz } from '../lib/content'
import type { GrammarPoint } from '../lib/types'
import { Icon, TopBar } from '../ui'
import Check from './Check'
import Done from './Praise'
import Flashcards from './Flashcards'
import { GrammarPractice } from './Grammar'
import ReadView from './ReadView'

type Step = 'learn' | 'grammar' | 'read' | 'check' | 'done'
const LABELS: Record<Step, string> = { learn: '單字', grammar: '文法', read: '閱讀', check: '檢測', done: '' }

/**
 * One paragraph, step by step. 檢測 always follows 閱讀; the other steps can be opened in any order.
 * 課文: learn first — 單字 → 文法 → 閱讀 → 檢測.
 * 課外閱讀: try it first, like the exam — 閱讀 → 檢測 → 單字 → 文法 — then she can read and be tested again.
 */
export default function Session({ unitId, paragraphId, start }: { unitId: string; paragraphId: string; start?: Step }) {
  const { go, refreshRewards, settings } = useApp()
  const stored = useLiveQuery(() => db.units.get(unitId), [unitId])
  const known = useLiveQuery(() => db.known.toArray().then(r => new Set(r.map(k => k.itemId))))
  const [picked, setStep] = useState<Step | null>(start ?? null)
  const [taps, setTaps] = useState(0)
  /** One 檢測 score per time through; a second one means she chose to read again. */
  const [scores, setScores] = useState<number[]>([])
  const [round, setRound] = useState(0)
  /** This paragraph was the last one missing from its unit. */
  const [unitDone, setUnitDone] = useState(false)

  const unit = stored?.data
  const index = unit?.paragraphs.findIndex(p => p.id === paragraphId) ?? -1
  const paragraph = unit?.paragraphs[index]
  const cards = useMemo(() => (unit && paragraph && known
    ? paragraphWords(unit, paragraph, settings.level, known).map(item => ({ item, unitId })) : []),
  [unit, paragraph, known, settings.level, unitId])
  const points = useMemo(() => {
    if (!unit || !paragraph) return []
    const map = itemMap(unit)
    return paragraph.cards.map(id => map.get(id)).filter((i): i is GrammarPoint => i?.kind === 'grammar').map(point => ({ unitId, point }))
  }, [unit, paragraph, unitId])
  // Picked once per time through, so a pack update mid-session doesn't reshuffle the quiz.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const quiz = useMemo(() => pickQuiz(paragraph?.questions ?? []), [paragraph?.id, round])

  if (!unit || !paragraph || !known) return null

  const magazine = categoryOf(unit) === 'magazine'
  const steps = (magazine ? ['read', 'check', 'learn', 'grammar'] as const : ['learn', 'grammar', 'read', 'check'] as const)
    .filter(s => (s !== 'grammar' || points.length > 0) && (s !== 'check' || quiz.length > 0))
  const step = picked ?? steps[0]

  const finish = async (all: number[]) => {
    const best = all.length ? Math.max(...all) : undefined
    const done = new Set((await db.paragraphs.toArray()).map(p => p.id))
    setUnitDone(!done.has(paragraph.id) && unit.paragraphs.every(p => p.id === paragraph.id || done.has(p.id)))
    await db.paragraphs.put({ id: paragraph.id, unitId, completedAt: Date.now(), score: best, taps })
    if (round === 0) await logActivity('paragraphs')
    setStep('done')
    await refreshRewards()
  }
  const next = (from: Step, all = scores) => {
    const to = steps[steps.indexOf(from as typeof steps[number]) + 1]
    // Reading again ends with the test: she has already done the cards.
    if (!to || (round > 0 && from === 'check')) finish(all)
    else { setStep(to); window.scrollTo(0, 0) }
  }
  const label = (from: Step) => {
    const to = steps[steps.indexOf(from as typeof steps[number]) + 1]
    return to === 'grammar' ? '接著學文法' : to === 'read' ? '開始閱讀' : '完成'
  }
  const again = () => { setRound(r => r + 1); setTaps(0); setStep('read'); window.scrollTo(0, 0) }

  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'unit', unitId })} title={`${unit.title} · ${paragraphName(paragraph, index)}`} />
      {step !== 'done' && (
        <div className="steps">
          {steps.map(s => s === 'check' || s === step
            ? <span key={s} className={s === step ? 'step on' : 'step'}>{LABELS[s]}</span>
            : <button key={s} className="step" onClick={() => setStep(s)}>{LABELS[s]}</button>)}
        </div>
      )}

      {step === 'learn' && (cards.length
        ? <>
          <Flashcards cards={cards} doneLabel={label('learn')} onDone={() => next('learn')} />
          <button className="btn ghost small-btn skip-read" onClick={() => next('learn')}>跳過單字卡 →</button>
        </>
        : <button className="btn primary" onClick={() => next('learn')}>{label('learn')}</button>)}
      {step === 'grammar' && <GrammarPractice key={paragraph.id} points={points} onDone={() => next('grammar')} doneLabel={label('grammar')} />}
      {step === 'read' && <ReadView key={round} unit={unit} paragraph={paragraph} onDone={t => { setTaps(t); next('read') }} />}
      {step === 'check' && <Check key={round} questions={quiz} onDone={n => {
        const all = [...scores, n]
        setScores(all)
        next('check', all)
      }} />}
      {step === 'done' && (
        <Done title={`你好棒！完成了這一${!unitDone ? '段' : magazine ? '篇' : '課'}的學習！`}
          facts={[`${cards.length} 個單字`, points.length > 0 && `${points.length} 個文法`,
            scores.length > 0 && `答對 ${scores.map(n => `${n} / ${quiz.length}`).join(' → ')}`].filter(Boolean).join(' · ')}>
          {magazine && <button className="btn" onClick={again}><Icon name="refresh" size={18} /> 再閱讀和檢測一次</button>}
          {magazine && index === unit.paragraphs.length - 1 && (unit.reading?.length ?? 0) > 0 && (
            <button className="btn" onClick={() => go({ name: 'reading', unitId })}><Icon name="article" size={18} /> 整篇閱讀測驗</button>
          )}
          <button className="btn primary" onClick={() => go({ name: 'unit', unitId })}>{magazine ? '回這一篇' : '回這一課'}</button>
        </Done>
      )}
    </div>
  )
}
