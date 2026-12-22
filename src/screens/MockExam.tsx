import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react'
import { useApp } from '../App'
import { activeUnits } from '../lib/db'
import { sortUnits } from '../lib/content'
import { answerText, buildPaper, LENGTHS, LETTERS, PLANS, type PaperQ, type Section, type Seg } from '../lib/practice'
import { recordDrill, setHard } from '../lib/srs'
import { Icon, TopBar } from '../ui'
import { BlankSentence } from './Grammar'
import UnitPicker from './UnitPicker'
import { PraiseLines, VerseLine } from './Praise'

type Answers = Record<number, number>

/** 模擬小考: the 段考's sections, sized by time, timed or not, scored by section at the end. */
export default function MockExam() {
  const { go } = useApp()
  const units = useLiveQuery(() => activeUnits().then(sortUnits))
  // Everything she has is ticked until she changes the range.
  const [chosen, setChosen] = useState<Set<string> | null>(null)
  const [minutes, setMinutes] = useState<number>(20)
  const [timed, setTimed] = useState(true)
  const [paper, setPaper] = useState<Section[] | null>(null)

  if (!units) return null
  const picked = chosen ?? new Set(units.map(u => u.id))

  if (paper) {
    return <Paper paper={paper} minutes={timed ? minutes : null} onExit={() => setPaper(null)} />
  }

  const start = () => {
    const range = units.filter(u => picked.has(u.id))
    setPaper(buildPaper(range, minutes, Math.random, units))
  }
  const total = Object.values(PLANS[minutes]).reduce((a, b) => a + (b ?? 0), 0)
  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'home' })} title="模擬小考" />
      <div className="card stack tight">
        <div className="row quiz-setting">
          <span className="tile-title">時間</span>
          <div className="seg">
            {LENGTHS.map(m => <button key={m} className={minutes === m ? 'on' : ''} onClick={() => setMinutes(m)}>{m} 分鐘</button>)}
          </div>
        </div>
        <div className="row quiz-setting">
          <span className="tile-title">計時</span>
          <div className="seg">
            <button className={timed ? 'on' : ''} onClick={() => setTimed(true)}>計時</button>
            <button className={!timed ? 'on' : ''} onClick={() => setTimed(false)}>不計時</button>
          </div>
        </div>
        <div className="muted small">約 {total} 題{timed ? '，時間到會自動交卷' : ''}</div>
      </div>
      <div className="section-title">範圍</div>
      <UnitPicker units={units} picked={picked} setPicked={f => setChosen(f(picked))}
        count={u => `${u.items.filter(i => i.official).length} 項`} />
      <button className="btn primary" disabled={picked.size === 0} onClick={start}>
        <Icon name="clock" size={18} /> 開始考試
      </button>
      <VerseLine at="mock" />
    </div>
  )
}

/** An exam paper: answer everything, hand in, then see each section's score and every answer explained. */
export function Paper({ paper, minutes, onExit, title = '模擬小考', after, onHandIn }: {
  paper: Section[]; minutes: number | null; onExit: () => void
  title?: string
  /** Buttons shown after handing in (default: 再考一次). */
  after?: ReactNode
  onHandIn?: (score: number, total: number, answers: Record<number, number>) => void
}) {
  const [answers, setAnswers] = useState<Answers>({})
  const [handedIn, setHandedIn] = useState(false)
  const [left, setLeft] = useState(minutes ? minutes * 60 : 0)
  const all = useMemo(() => paper.flatMap(s => s.questions.map(q => ({ s, q }))), [paper])
  const handIn = () => {
    if (handedIn) return
    setHandedIn(true)
    window.scrollTo(0, 0)
    onHandIn?.(all.filter(({ q }) => answers[q.n] === q.answer).length, all.length, answers)
    for (const { q } of all) {
      const right = answers[q.n] === q.answer
      if (q.drill) recordDrill(q.drill.unitId, q.drill.grammarId, q.drill.drillId, right)
      if (q.item && !right) setHard(q.item.unitId, q.item.itemId, true)
    }
  }

  const timeUp = useEffectEvent(handIn)
  useEffect(() => {
    if (!minutes || handedIn) return
    const end = Date.now() + left * 1000
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) { clearInterval(t); timeUp() }
    }, 1000)
    return () => clearInterval(t)
    // Started once per paper; `left` is only the starting point.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [minutes, handedIn])

  const answered = all.filter(({ q }) => answers[q.n] !== undefined).length
  const score = all.filter(({ q }) => answers[q.n] === q.answer).length
  const pick = (n: number, i: number) => !handedIn && setAnswers(a => ({ ...a, [n]: i }))

  return (
    <div className="stack paper">
      <TopBar onBack={() => {
        if (handedIn || confirm('離開的話這份考卷不會保留。確定要離開嗎？')) onExit()
      }} title={title} right={minutes && !handedIn
        ? <span className={`timer ${left < 60 ? 'low' : ''}`}><Icon name="clock" size={16} /> {clock(left)}</span>
        : undefined} />

      {handedIn && (
        <div className="card center">
          <div className="quiz-score">{score} / {all.length}</div>
          <div className="h2">{score >= all.length * 0.8 ? '太棒了！考得很好！' : answered === all.length ? '你好棒！認真寫完了！' : '繼續加油！'}</div>
          {!!minutes && left === 0 && <div className="muted small">時間到，已自動交卷。</div>}
          <PraiseLines />
          <VerseLine at="result" />
          {all.some(({ q }) => q.item && answers[q.n] !== q.answer) && <div className="muted small">錯的單字已加到「生難字」。</div>}
          {paper.length > 1 && <div className="score-table">
            {paper.map((s, i) => {
              const right = s.questions.filter(q => answers[q.n] === q.answer).length
              return <div key={i} className="row"><span>{s.title}</span><span className={right === s.questions.length ? 'right' : ''}>{right} / {s.questions.length}</span></div>
            })}
          </div>}
          {after && <div className="stack tight">{after}</div>}
        </div>
      )}

      {paper.map((s, si) => (
        <section key={si} className="stack paper-section">
          <div className="section-head">
            <span className="tile-title">{'一二三四五六七八'[si]}、{s.title}</span>
            {s.source && <span className="muted small">{s.source}</span>}
          </div>
          {s.passage && <Passage segs={s.passage} section={s} answers={answers} handedIn={handedIn} />}
          {s.options && (
            <div className={`card option-box ${s.kind}`}>
              {s.options.map((o, i) => <span key={i} className="opt-line"><b>({LETTERS[i]})</b> {o}</span>)}
            </div>
          )}
          {s.questions.map(q => (
            <Question key={q.n} s={s} q={q} chosen={answers[q.n]} handedIn={handedIn} onPick={i => pick(q.n, i)} />
          ))}
        </section>
      ))}

      {!handedIn ? (
        <button className="btn primary" onClick={() => {
          if (answered < all.length && !confirm(`還有 ${all.length - answered} 題沒寫。確定交卷？`)) return
          handIn()
        }}>交卷（已作答 {answered} / {all.length}）</button>
      ) : after ?? <button className="btn primary" onClick={onExit}>再考一次</button>}
    </div>
  )
}

function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function Passage({ segs, section, answers, handedIn }: { segs: Seg[]; section: Section; answers: Answers; handedIn: boolean }) {
  const byN = new Map(section.questions.map(q => [q.n, q]))
  const paras: Seg[][] = [[]]
  for (const g of segs) if ('br' in g) paras.push([]); else paras[paras.length - 1].push(g)
  return (
    <div className="card passage">
      {paras.map((p, i) => (
        <p key={i}>
          {p.map((g, j) => {
            if ('text' in g) return <span key={j}>{g.text}</span>
            if (!('blank' in g)) return null
            const q = byN.get(g.blank)
            const chosen = answers[g.blank]
            const state = !handedIn || !q ? '' : chosen === q.answer ? 'right' : 'wrong'
            const shown = handedIn && q ? answerText(section, q) : chosen !== undefined ? `(${LETTERS[chosen]})` : ''
            return <span key={j} className={`gap ${state}`}><sup>{g.blank}</sup>{shown || '\u00a0'}</span>
          })}
        </p>
      ))}
    </div>
  )
}

function Question({ s, q, chosen, handedIn, onPick }: {
  s: Section; q: PaperQ; chosen: number | undefined; handedIn: boolean; onPick: (i: number) => void
}) {
  const right = chosen === q.answer
  const shared = !q.options
  const options = q.options ?? s.options ?? []
  return (
    <div className={`paper-q ${handedIn ? (right ? 'is-right' : 'is-wrong') : ''}`}>
      <div className="paper-q-head">
        <span className="qnum">{q.n}.</span>
        {q.prompt && <span><BlankSentence text={q.prompt} fill={handedIn ? q.options?.[q.answer] : undefined} /></span>}
        {q.parts && (
          <span>{q.parts.map((p, i) => p.blank
            ? (handedIn ? <b key={i} className="filled">{p.text}</b> : <span key={i} className="blank">＿＿＿</span>)
            : <span key={i}>{p.text}</span>)}</span>
        )}
      </div>
      {shared ? (
        <div className="letters">
          {options.map((_, i) => {
            const state = !handedIn ? (chosen === i ? 'chosen' : '') : i === q.answer ? 'right' : chosen === i ? 'wrong' : ''
            return <button key={i} className={`letter-btn ${state}`} disabled={handedIn} aria-label={`${q.n} ${LETTERS[i]}`} onClick={() => onPick(i)}>{LETTERS[i]}</button>
          })}
        </div>
      ) : (
        <div className="stack tight">
          {options.map((o, i) => {
            const state = !handedIn ? (chosen === i ? 'chosen' : '') : i === q.answer ? 'right' : chosen === i ? 'wrong' : ''
            return (
              <button key={i} className={`option compact ${state}`} disabled={handedIn} onClick={() => onPick(i)}>
                <span className="letter">({LETTERS[i]})</span> {o}
                {handedIn && q.glosses?.[i] && <span className="opt-gloss">{q.glosses[i]}</span>}
              </button>
            )
          })}
        </div>
      )}
      {handedIn && (
        <div className="paper-q-review">
          <span className={right ? 'feedback right' : 'feedback wrong'}>
            {right ? '✓ 答對' : `✗ 答案 (${LETTERS[q.answer]})${shared ? ` ${options[q.answer]}` : ''}`}
          </span>
          {q.explain && <div className="explain">{q.explain}</div>}
          {q.zh && <div className="quiz-zh">{q.zh}</div>}
        </div>
      )}
    </div>
  )
}
