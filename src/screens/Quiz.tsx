import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useApp } from '../App'
import { db } from '../lib/db'
import { sortUnits, termSpeech } from '../lib/content'
import {
  isName, kindLabel, mixedQuiz, norm, quizPool, shuffle, spelledRight, vocabQuiz, VOCAB_TYPES,
  type ParagraphSrc, type Part, type QuizQuestion, type VocabType,
} from '../lib/quiz'
import { speak } from '../lib/speech'
import { rate, Rating } from '../lib/srs'
import { Bar, Icon, TopBar } from '../ui'
import UnitPicker from './UnitPicker'

export type QuizMode = 'vocab' | 'mixed'

const SIZES: Record<QuizMode, number[]> = { vocab: [10, 20, 30, 0], mixed: [15, 25, 35] }
const TITLES: Record<QuizMode, string> = { vocab: '單字抽考', mixed: '綜合測驗' }

interface Answer { q: QuizQuestion; right: boolean; given: string }

/** 單字抽考 and 綜合測驗: pick a range and how many questions, take the quiz, see the score. */
export default function Quiz({ mode }: { mode: QuizMode }) {
  const { go } = useApp()
  const units = useLiveQuery(() => db.units.toArray().then(sortUnits))
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [words, setWords] = useState(true)
  const [phrases, setPhrases] = useState(true)
  const [type, setType] = useState<VocabType>('spell')
  const [size, setSize] = useState(mode === 'vocab' ? 20 : 25)
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null)
  const [run, setRun] = useState(0)

  const chosen = useMemo(() => (units ?? []).filter(u => picked.has(u.id)), [units, picked])
  const pool = useMemo(() => quizPool(chosen, { words, phrases }), [chosen, words, phrases])
  // Wrong options can come from any unit, so a small range still gets four choices.
  const optionPool = useMemo(() => quizPool(units ?? [], { words: true, phrases: true }), [units])
  if (!units) return null

  const build = () => {
    if (mode === 'vocab') return vocabQuiz(pool, optionPool, type, size || pool.length)
    const paragraphs: ParagraphSrc[] = chosen.flatMap(u => u.data.paragraphs.map(p => ({
      unitId: u.id, title: u.data.title, sentences: p.sentences.map(s => s.text),
    })))
    return mixedQuiz(pool, optionPool, paragraphs, size)
  }
  const start = () => { setQuestions(build()); setRun(r => r + 1) }

  if (questions) {
    return (
      <div className="stack">
        <TopBar onBack={() => setQuestions(null)} title={`${TITLES[mode]} · ${questions.length} 題`} />
        {questions.length === 0 ? (
          <div className="card center">
            <div className="h2">這個範圍出不了題目</div>
            <div className="muted small">多勾幾個單元，或把單字和片語都勾起來。</div>
          </div>
        ) : (
          <QuizRun key={run} questions={questions} onAgain={start}
            onRetry={wrong => { setQuestions(shuffle(wrong)); setRun(r => r + 1) }}
            onHome={() => go({ name: 'home' })} />
        )}
      </div>
    )
  }

  const count = mode === 'vocab' ? Math.min(size || pool.length, pool.length) : size
  return (
    <div className="stack">
      <TopBar onBack={() => go({ name: 'home' })} title={TITLES[mode]} />
      <div className="muted small">
        {mode === 'vocab'
          ? '勾選範圍，從裡面的官方單字和片語隨機抽考。'
          : '像學校小考一樣：英選中、中選英、拼字、單字變化、例句挖空、片語填空和段落排序都會考到。'}
      </div>

      <UnitPicker units={units} picked={picked} setPicked={setPicked}
        count={u => `${u.items.filter(i => i.official && !isName(i) && (i.kind === 'word' ? words : phrases)).length} 個`} />

      <div className="card stack quiz-setting">
        <div className="row">
          <span className="tile-title grow">考的內容</span>
          <label className="row gap small"><input type="checkbox" className="check" checked={words} onChange={e => setWords(e.target.checked)} /> 單字</label>
          <label className="row gap small"><input type="checkbox" className="check" checked={phrases} onChange={e => setPhrases(e.target.checked)} /> 片語</label>
        </div>
        {mode === 'vocab' && (
          <div className="row">
            <span className="tile-title grow">題型</span>
            <div className="seg" role="radiogroup" aria-label="題型">
              {VOCAB_TYPES.map(t => (
                <button key={t.type} role="radio" aria-checked={type === t.type} className={type === t.type ? 'on' : ''}
                  onClick={() => setType(t.type)}>{t.label}</button>
              ))}
            </div>
          </div>
        )}
        <div className="row">
          <span className="tile-title grow">題數</span>
          <div className="seg" role="radiogroup" aria-label="題數">
            {SIZES[mode].map(n => (
              <button key={n} role="radio" aria-checked={size === n} className={size === n ? 'on' : ''}
                onClick={() => setSize(n)}>{n ? `${n} 題` : '全部'}</button>
            ))}
          </div>
        </div>
      </div>

      <button className="btn primary" disabled={pool.length === 0} onClick={start}>
        {pool.length === 0 ? '先勾選範圍' : `開始${TITLES[mode]}（${count} 題）`}
      </button>
    </div>
  )
}

function QuizRun({ questions, onAgain, onRetry, onHome }: {
  questions: QuizQuestion[]; onAgain: () => void; onRetry: (wrong: QuizQuestion[]) => void; onHome: () => void
}) {
  const [answers, setAnswers] = useState<Answer[]>([])
  const q = questions[answers.length]
  if (!q) return <Results answers={answers} onAgain={onAgain} onRetry={onRetry} onHome={onHome} />

  const next = (a: Omit<Answer, 'q'>) => setAnswers(prev => [...prev, { q, ...a }])
  const k = `${answers.length}:${q.id}`
  return (
    <>
      <Bar value={answers.length / questions.length} />
      <div className="row">
        <span className="muted small grow">第 {answers.length + 1} / {questions.length} 題</span>
        <span className="kind">{kindLabel(q.kind)}</span>
      </div>
      {q.kind === 'order' ? <OrderQ key={k} q={q} onNext={next} />
        : q.kind === 'spell' || q.kind === 'cloze' || q.kind === 'forms' ? <TypeQ key={k} q={q} onNext={next} />
          : <ChoiceQ key={k} q={q} onNext={next} />}
    </>
  )
}

type OnNext = (a: { right: boolean; given: string }) => void

function Sentence({ parts, open }: { parts: Part[]; open: boolean }) {
  return (
    <div className="quiz-sentence">
      {parts.map((p, i) => p.blank
        ? <span key={i} className={open ? 'blank open' : 'blank'}>{open ? p.text : ' '.repeat(6)}</span>
        : <span key={i}>{p.text}</span>)}
    </div>
  )
}

function SayButton({ text }: { text: string }) {
  return (
    <button className="icon-btn" aria-label="發音" onClick={() => speak(termSpeech(text))}><Icon name="volume" /></button>
  )
}

function Feedback({ right, children }: { right: boolean; children?: ReactNode }) {
  return <div className={right ? 'feedback right' : 'feedback wrong'}>{right ? '答對了！' : <>正確答案：{children}</>}</div>
}

function ChoiceQ({ q, onNext }: { q: Extract<QuizQuestion, { kind: 'enzh' | 'zhen' | 'phrase' }>; onNext: OnNext }) {
  const [picked, setPicked] = useState<number | null>(null)
  const { item } = q.src
  const done = picked !== null
  return (
    <>
      {q.kind === 'enzh' && (
        <div className="quiz-prompt row gap">
          <span className="quiz-term">{item.text}</span>
          {item.pos && <span className="muted">{item.pos}</span>}
          <SayButton text={item.text} />
        </div>
      )}
      {q.kind === 'zhen' && (
        <div className="quiz-prompt"><span className="quiz-term">{item.zh}</span> {item.pos && <span className="muted">{item.pos}</span>}</div>
      )}
      {q.kind === 'phrase' && (
        <>
          <div className="muted small">選出適合填入空格的片語</div>
          <Sentence parts={q.parts} open={done} />
        </>
      )}
      <div className="stack tight">
        {q.options.map((opt, i) => {
          const state = !done ? '' : i === q.answer ? 'right' : i === picked ? 'wrong' : ''
          return <button key={i} className={`option ${state}`} disabled={done} onClick={() => setPicked(i)}>{opt}</button>
        })}
      </div>
      {done && (
        <>
          <Feedback right={picked === q.answer}>{q.options[q.answer]}</Feedback>
          {q.kind === 'phrase' && <div className="muted small">{item.text}　{item.zh}</div>}
          <button className="btn primary" onClick={() => onNext({ right: picked === q.answer, given: q.options[picked] })}>下一題</button>
        </>
      )}
    </>
  )
}

function TypeQ({ q, onNext }: { q: Extract<QuizQuestion, { kind: 'spell' | 'cloze' | 'forms' }>; onNext: OnNext }) {
  const labels = q.kind === 'forms' ? q.labels : ['']
  const [values, setValues] = useState(labels.map(() => ''))
  const [right, setRight] = useState<boolean | null>(null)
  const { item } = q.src

  const correct = q.kind === 'spell' ? item.text : q.kind === 'cloze' ? q.answer : q.answers.join(', ')
  const check = () => q.kind === 'spell' ? spelledRight(values[0], item)
    : q.kind === 'cloze' ? norm(values[0]) === norm(q.answer)
      : q.answers.every((a, i) => norm(values[i]) === norm(a))
  const given = values.map(v => v.trim()).join(', ')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (right === null) { if (values.some(v => v.trim())) setRight(check()) }
    else onNext({ right, given })
  }

  return (
    <form className="stack" onSubmit={submit}>
      {q.kind === 'spell' && (
        <div className="quiz-prompt">
          <span className="quiz-term">{item.zh}</span> {item.pos && <span className="muted">{item.pos}</span>}
          <div className="hint">{q.hint}</div>
        </div>
      )}
      {q.kind === 'cloze' && (
        <>
          <Sentence parts={q.parts} open={right !== null} />
          <div className="muted small">提示：{item.zh}　<span className="hint">{q.hint}</span></div>
        </>
      )}
      {q.kind === 'forms' && (
        <div className="quiz-prompt">
          <span className="quiz-term">{q.base}</span>
          <span className="muted"> 的{q.labels.join('、')}</span>
        </div>
      )}
      {labels.map((label, i) => (
        <label key={i} className="stack tight">
          {label && <span className="muted small">{label}</span>}
          <input className={`input quiz-input ${right === null ? '' : right ? 'right' : 'wrong'}`} value={values[i]}
            aria-label={label || '答案'} autoFocus={i === 0} autoCapitalize="none" autoCorrect="off" autoComplete="off"
            spellCheck={false} readOnly={right !== null}
            onChange={e => setValues(v => v.map((x, j) => j === i ? e.target.value : x))} />
        </label>
      ))}
      {right === null ? (
        <button className="btn primary" type="submit" disabled={values.every(v => !v.trim())}>送出</button>
      ) : (
        <>
          <div className="row gap">
            <Feedback right={right}>{correct}</Feedback>
            {q.kind !== 'forms' && <SayButton text={q.kind === 'cloze' ? q.answer : item.text} />}
          </div>
          <button className="btn primary" type="submit">下一題</button>
        </>
      )}
    </form>
  )
}

function OrderQ({ q, onNext }: { q: Extract<QuizQuestion, { kind: 'order' }>; onNext: OnNext }) {
  const [built, setBuilt] = useState<number[]>([])
  const [checked, setChecked] = useState<boolean | null>(null)
  const left = q.shuffled.filter(i => !built.includes(i))
  const isRight = built.every((v, i) => v === i)

  return (
    <>
      <div className="muted small">把句子排成正確的順序（{q.title}）</div>
      <ol className={`order-list ${checked === null ? '' : checked ? 'right' : 'wrong'}`}>
        {built.length === 0 && <li className="muted small none">依序點下面的句子</li>}
        {built.map((i, at) => (
          <li key={i}>
            <button className={`sentence-chip ${checked === null ? '' : i === at ? 'right' : 'wrong'}`} disabled={checked !== null}
              onClick={() => setBuilt(b => b.filter(x => x !== i))}>{q.sentences[i]}</button>
          </li>
        ))}
      </ol>
      <div className="stack tight">
        {left.map(i => <button key={i} className="sentence-chip" onClick={() => setBuilt(b => [...b, i])}>{q.sentences[i]}</button>)}
      </div>
      {checked === null ? (
        <button className="btn primary" disabled={built.length < q.sentences.length} onClick={() => setChecked(isRight)}>對答案</button>
      ) : (
        <>
          <Feedback right={checked}>
            <ol className="order-answer">{q.sentences.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </Feedback>
          <button className="btn primary" onClick={() => onNext({ right: checked, given: built.map(i => q.sentences[i]).join(' ') })}>下一題</button>
        </>
      )}
    </>
  )
}

/** The question as the student saw it, for the results list. */
function asked(q: QuizQuestion) {
  const gaps = (parts: Part[]) => parts.map(p => p.blank ? '____' : p.text).join('')
  switch (q.kind) {
    case 'enzh': return q.src.item.text
    case 'zhen': case 'spell': return `${q.src.item.zh} ${q.src.item.pos ?? ''}`.trim()
    case 'cloze': return gaps(q.parts)
    case 'phrase': return gaps(q.parts)
    case 'forms': return `${q.base} 的${q.labels.join('、')}`
    case 'order': return q.title
  }
}
function rightAnswer(q: QuizQuestion) {
  switch (q.kind) {
    case 'enzh': case 'zhen': case 'phrase': return q.options[q.answer]
    case 'spell': return q.src.item.text
    case 'cloze': return q.answer
    case 'forms': return q.answers.join(', ')
    case 'order': return q.sentences.join(' ')
  }
}

function Results({ answers, onAgain, onRetry, onHome }: {
  answers: Answer[]; onAgain: () => void; onRetry: (wrong: QuizQuestion[]) => void; onHome: () => void
}) {
  const wrong = answers.filter(a => !a.right)
  const score = answers.length - wrong.length
  const [added, setAdded] = useState<number | null>(null)
  // Cards to review: each wrong word or phrase once (段落排序 has no card).
  const cards = [...new Map(wrong.flatMap(a => a.q.kind === 'order' ? [] : [[a.q.src.item.id, a.q.src] as const])).values()]

  const addToReview = async () => {
    for (const s of cards) await rate(s.item.id, s.unitId, Rating.Again)
    setAdded(cards.length)
  }

  return (
    <>
      <div className="card center">
        <div className="muted small">成績</div>
        <div className="quiz-score">{score} / {answers.length}</div>
        <div className="muted">{Math.round((score / answers.length) * 100)} 分{wrong.length === 0 ? '　全對，太厲害了！' : ''}</div>
      </div>
      {wrong.length > 0 && (
        <>
          <button className="btn primary" onClick={() => onRetry(wrong.map(a => a.q))}>重考錯的 {wrong.length} 題</button>
          {cards.length > 0 && (
            <button className="btn" disabled={added !== null} onClick={addToReview}>
              {added === null ? `把錯的 ${cards.length} 個加入澆水複習` : `已加入 ${added} 張到澆水複習`}
            </button>
          )}
          <div className="section-title">答錯的題目</div>
          <div className="card list">
            {wrong.map((a, i) => (
              <div key={i} className="list-row quiz-wrong">
                <span className="kind">{kindLabel(a.q.kind)}</span>
                <span className="grow stack tight">
                  <span className="tile-title">{asked(a.q)}</span>
                  <span className="small">正確：{rightAnswer(a.q)}</span>
                  <span className="small wrong-text">你的答案：{a.given || '（空白）'}</span>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      <button className="btn" onClick={onAgain}>同樣範圍再考一次</button>
      <button className="btn ghost" onClick={onHome}>回首頁</button>
    </>
  )
}
