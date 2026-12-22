import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useApp } from '../App'
import { db, getKv, readingKey as bestKey, setKv, type ChallengeBest as Best } from '../lib/db'
import { categoryOf, paragraphName } from '../lib/content'
import { readingPaper } from '../lib/practice'
import type { Unit } from '../lib/types'
import { Icon, TopBar } from '../ui'
import Flashcards from './Flashcards'
import { GrammarPractice } from './Grammar'
import { Paper } from './MockExam'
import Done from './Praise'
import ReadView from './ReadView'

type Step = { name: 'test' } | { name: 'read'; index: number } | { name: 'words' } | { name: 'grammar' } | { name: 'done' }

/**
 * 整篇閱讀測驗: answer a whole text's exam questions first, then study it in the reading view,
 * then review its key words and grammar. Opened from the unit's page.
 */
export default function ReadingPractice({ unitId }: { unitId: string }) {
  const { go } = useApp()
  const unit = useLiveQuery(() => db.units.get(unitId), [unitId])?.data
  return unit ? <Practice unit={unit} onExit={() => go({ name: 'unit', unitId })} /> : null
}

function Practice({ unit, onExit }: { unit: Unit; onExit: () => void }) {
  const [step, setStep] = useState<Step>({ name: 'test' })
  const paper = useMemo(() => readingPaper(unit), [unit])
  const words = useMemo(() => unit.items.filter(i => i.official).map(item => ({ item, unitId: unit.id })), [unit])
  const points = useMemo(() => unit.grammar.map(point => ({ unitId: unit.id, point })), [unit])
  const afterRead = () => setStep(words.length ? { name: 'words' } : points.length ? { name: 'grammar' } : { name: 'done' })

  const saveScore = async (score: number, total: number) => {
    const prev = await getKv<Best | null>(bestKey(unit.id), null)
    if (!prev || score > prev.best) await setKv(bestKey(unit.id), { best: score, total })
  }

  if (step.name === 'test') {
    return (
      <Paper paper={paper} minutes={null} onExit={onExit} title="整篇閱讀測驗" onHandIn={saveScore}
        after={<button className="btn primary" onClick={() => setStep({ name: 'read', index: 0 })}>
          <Icon name="book" size={18} /> 進入閱讀學習
        </button>} />
    )
  }

  const steps = [
    { id: 'read', label: '閱讀' },
    ...(words.length ? [{ id: 'words', label: '重點單字' }] : []),
    ...(points.length ? [{ id: 'grammar', label: '文法' }] : []),
  ]
  return (
    <div className="stack">
      <TopBar onBack={onExit} title={unit.title} />
      {step.name !== 'done' && (
        <div className="steps">
          {steps.map(s => s.id === step.name
            ? <span key={s.id} className="step on">{s.label}</span>
            : <button key={s.id} className="step" onClick={() => setStep(s.id === 'read' ? { name: 'read', index: 0 } : s.id === 'words' ? { name: 'words' } : { name: 'grammar' })}>{s.label}</button>)}
        </div>
      )}
      {step.name === 'read' && (() => {
        const p = unit.paragraphs[step.index]
        const last = step.index + 1 >= unit.paragraphs.length
        return (
          <>
            <div className="muted small">{paragraphName(p, step.index)} · {step.index + 1} / {unit.paragraphs.length}</div>
            <ReadView key={p.id} unit={unit} paragraph={p}
              onDone={() => (last ? afterRead() : setStep({ name: 'read', index: step.index + 1 }))} />
          </>
        )
      })()}
      {step.name === 'words' && (
        <Flashcards cards={words} doneLabel={points.length ? '接著複習文法' : '完成'}
          onDone={() => setStep(points.length ? { name: 'grammar' } : { name: 'done' })} />
      )}
      {step.name === 'grammar' && <GrammarPractice points={points} onDone={() => setStep({ name: 'done' })} />}
      {step.name === 'done' && (
        <Done title="你好棒！完成了這一篇的學習！">
          <button className="btn primary" onClick={onExit}>{categoryOf(unit) === 'magazine' ? '回這一篇' : '回這一課'}</button>
        </Done>
      )}
    </div>
  )
}
