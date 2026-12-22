import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useApp } from '../App'
import { activeUnits } from '../lib/db'
import { categoryOf, sortUnits } from '../lib/content'
import { LETTERS, type DrillRef } from '../lib/practice'
import { recordDrill } from '../lib/srs'
import type { ExamQuestion, GrammarPoint } from '../lib/types'
import { Bar, Icon, TopBar } from '../ui'
import ItemDetails from './ItemDetails'
import UnitPicker from './UnitPicker'
import Done, { VerseLine } from './Praise'

/** A sentence with its ___ shown as a blank, or filled with the answer once she has answered. */
export function BlankSentence({ text, fill }: { text: string; fill?: string }) {
  const parts = text.split('___')
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>{p}{i < parts.length - 1 && (fill ? <b className="filled">{fill}</b> : <span className="blank">＿＿＿</span>)}</span>
      ))}
    </>
  )
}

/** One school-style 4-choice question. After answering: right/wrong, why, and the sentence in 中文. */
export function ExamChoice({ q, onAnswer, onNext, nextLabel = '下一題' }: {
  q: ExamQuestion; onAnswer?: (right: boolean) => void; onNext: () => void; nextLabel?: string
}) {
  const [picked, setPicked] = useState<number | null>(null)
  const done = picked !== null
  return (
    <>
      <div className="quiz-sentence"><BlankSentence text={q.prompt} fill={done ? q.options[q.answer] : undefined} /></div>
      <div className="stack tight">
        {q.options.map((opt, i) => {
          const state = !done ? '' : i === q.answer ? 'right' : i === picked ? 'wrong' : ''
          return (
            <button key={i} className={`option ${state}`} disabled={done}
              onClick={() => { setPicked(i); onAnswer?.(i === q.answer) }}>
              <span className="letter">({LETTERS[i]})</span> {opt}
            </button>
          )
        })}
      </div>
      {done && (
        <>
          <div className={picked === q.answer ? 'feedback right' : 'feedback wrong'}>
            {picked === q.answer ? '答對了！' : `正確答案是 (${LETTERS[q.answer]}) ${q.options[q.answer]}`}
          </div>
          {q.explain && <div className="explain">{q.explain}</div>}
          {q.zh && <div className="quiz-zh">{q.zh}</div>}
          <button className="btn primary" onClick={onNext}>{nextLabel}</button>
        </>
      )}
    </>
  )
}

/** A grammar point as a card: name, pattern, 中文 explanation, examples. */
export function GrammarCard({ point }: { point: GrammarPoint }) {
  return (
    <div className="card grammar-card">
      <span className="kind kind-grammar">文法</span>
      <div className="h2">{point.name}</div>
      <ItemDetails item={point} />
    </div>
  )
}

/**
 * Drills one after another. Each answer is recorded; "看文法說明" opens the point's card.
 * Ends with the score and the points to look at again.
 */
export function DrillRun({ drills, onDone, doneLabel = '完成' }: { drills: DrillRef[]; onDone: () => void; doneLabel?: string }) {
  const [index, setIndex] = useState(0)
  const [missed, setMissed] = useState<DrillRef[]>([])
  const [showCard, setShowCard] = useState(false)
  const d = drills[index]

  if (!d) {
    const points = [...new Map(missed.map(m => [`${m.unitId}:${m.point.id}`, m.point])).values()]
    return (
      <div className="stack">
        <div className="card center">
          <div className="quiz-score">{drills.length - missed.length} / {drills.length}</div>
          <div className="muted">{missed.length ? '做得很好！錯的題目會再練到。' : '太棒了，全對！'}</div>
        </div>
        {points.length > 0 && <div className="section-title">再看一次這些文法</div>}
        {points.map(p => <GrammarCard key={p.id} point={p} />)}
        <button className="btn primary" onClick={onDone}>{doneLabel}</button>
      </div>
    )
  }
  return (
    <div className="stack">
      <Bar value={index / drills.length} />
      <div className="row">
        <span className="muted small">第 {index + 1} / {drills.length} 題 · {d.point.name}</span>
        <button className="btn small-btn ghost nowrap" onClick={() => setShowCard(s => !s)}>{showCard ? '收起說明' : '看文法說明'}</button>
      </div>
      {showCard && <GrammarCard point={d.point} />}
      <ExamChoice key={`${d.unitId}:${d.drill.id}`} q={d.drill}
        onAnswer={right => {
          recordDrill(d.unitId, d.point.id, d.drill.id, right)
          if (!right) setMissed(m => [...m, d])
        }}
        onNext={() => { setShowCard(false); setIndex(i => i + 1) }} />
    </div>
  )
}

/**
 * Learning grammar point by point: the explanation card, then its drills.
 * Points without drills are just read.
 */
export function GrammarPractice({ points, onDone, doneLabel = '完成' }: {
  points: { unitId: string; point: GrammarPoint }[]; onDone: () => void; doneLabel?: string
}) {
  const [index, setIndex] = useState(0)
  const [drilling, setDrilling] = useState(false)
  const cur = points[index]
  const next = () => { setDrilling(false); if (index + 1 >= points.length) onDone(); else setIndex(index + 1) }

  if (!cur) return <button className="btn primary" onClick={onDone}>{doneLabel}</button>
  const drills = (cur.point.drills ?? []).map(drill => ({ unitId: cur.unitId, point: cur.point, drill }))
  const last = index + 1 >= points.length
  return (
    <div className="stack">
      <div className="muted small">文法 {index + 1} / {points.length}</div>
      {drilling
        ? <DrillRun key={`${cur.unitId}:${cur.point.id}`} drills={drills} onDone={next} doneLabel={last ? doneLabel : '下一個文法'} />
        : <>
          <GrammarCard point={cur.point} />
          {drills.length > 0
            ? <button className="btn primary" onClick={() => setDrilling(true)}>練習 {drills.length} 題</button>
            : <button className="btn primary" onClick={next}>{last ? doneLabel : '下一個文法'}</button>}
          {drills.length > 0 && <button className="btn ghost small-btn" onClick={next}>跳過練習 →</button>}
        </>}
    </div>
  )
}

/** 文法總複習: pick textbook units, go through every grammar point with its drills. */
export function GrammarReview() {
  const { go } = useApp()
  const units = useLiveQuery(() => activeUnits().then(us => sortUnits(us).filter(u => categoryOf(u.data) === 'textbook')))
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [started, setStarted] = useState(false)
  const [finished, setFinished] = useState(false)
  const points = useMemo(() => (units ?? []).filter(u => picked.has(u.id))
    .flatMap(u => u.data.grammar.map(point => ({ unitId: u.id, point }))), [units, picked])

  if (!units) return null
  const drills = points.reduce((n, p) => n + (p.point.drills?.length ?? 0), 0)
  return (
    <div className="stack">
      <TopBar onBack={() => (started ? setStarted(false) : go({ name: 'home' }))} title="文法總複習" />
      {started
        ? <GrammarPractice points={points} onDone={() => { setStarted(false); setFinished(true) }} doneLabel="完成總複習" />
        : <>
          {finished && <Done title="你好棒！完成了文法總複習！" />}
          <UnitPicker units={units} picked={picked} setPicked={setPicked}
            count={u => `${u.grammar.length} 個文法`} />
          <button className="btn primary" disabled={points.length === 0} onClick={() => { setStarted(true); setFinished(false) }}>
            <Icon name="list" size={18} /> 開始（{points.length} 個文法 · {drills} 題）
          </button>
          {!finished && <VerseLine at="grammar" />}
        </>}
    </div>
  )
}
