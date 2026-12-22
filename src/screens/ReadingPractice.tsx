import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useApp } from '../App'
import { activeUnits, getKv, readingKey as bestKey, setKv, type ChallengeBest as Best } from '../lib/db'
import { categoryOf, paragraphName, sortUnits } from '../lib/content'
import { readingPaper } from '../lib/practice'
import type { Unit } from '../lib/types'
import { CategoryIcon, Icon, TopBar } from '../ui'
import Flashcards from './Flashcards'
import { GrammarPractice } from './Grammar'
import { Paper } from './MockExam'
import ReadView from './ReadView'

type Step = { name: 'test' } | { name: 'read'; index: number } | { name: 'words' } | { name: 'grammar' } | { name: 'done' }

/**
 * 閱讀練習: answer a magazine article's exam questions first, then study it in the reading view,
 * then review its key words and grammar. With `only`, it opens that article straight away (from its card at home).
 */
export default function ReadingPractice({ only }: { only?: string }) {
  const { go } = useApp()
  const units = useLiveQuery(() => activeUnits().then(us => sortUnits(us).filter(u => (u.data.reading?.length ?? 0) > 0)
    .sort((a, b) => Number(categoryOf(a.data) === 'textbook') - Number(categoryOf(b.data) === 'textbook'))))
  const best = useLiveQuery(async () => new Map(await Promise.all((units ?? []).map(async u =>
    [u.id, await getKv<Best | null>(bestKey(u.id), null)] as const))), [units])
  const [unitId, setUnitId] = useState<string | null>(only ?? null)

  if (!units) return null
  const unit = units.find(u => u.id === unitId)?.data
  if (unit) return <Practice unit={unit} home={!!only}
    onExit={() => (only ? go({ name: 'home' }) : setUnitId(null))} />

  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'home' })} title="閱讀練習" />
      <div className="muted small">先像考試一樣讀文章、作答。交卷後看詳解，再進入閱讀模式把文章讀懂，最後複習重點單字和文法。</div>
      {units.length === 0 && <div className="card center"><Icon name="article" size={32} /><div>還沒有附閱讀測驗的文章。</div></div>}
      <div className="card list">
        {units.map(u => {
          const b = best?.get(u.id)
          return (
            <button key={u.id} className="list-row link-row" onClick={() => setUnitId(u.id)}>
              <CategoryIcon category={categoryOf(u.data)} />
              <span className="grow">
                <span className="tile-title">{u.data.title}</span>
                <span className="muted small"> · {u.data.reading!.length} 題</span>
              </span>
              <span className="muted small nowrap">{b ? `最佳 ${b.best}/${b.total}` : '還沒做'}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Practice({ unit, home, onExit }: { unit: Unit; home: boolean; onExit: () => void }) {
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
      <Paper paper={paper} minutes={null} onExit={onExit} title="閱讀練習" onHandIn={saveScore}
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
        <div className="card center done">
          <span className="big-stamp"><Icon name="leaf" size={40} /></span>
          <div className="h2">這篇讀完了！</div>
          <button className="btn primary" onClick={onExit}>{home ? '回首頁' : '回閱讀練習'}</button>
        </div>
      )}
    </div>
  )
}
