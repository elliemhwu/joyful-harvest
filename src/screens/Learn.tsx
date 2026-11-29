import { useEffect, useMemo, useRef, useState } from 'react'
import { itemMeta, itemTitle, kindLabel, termSpeech } from '../lib/content'
import {
  answer, checkWritten, counts, currentCard, finished, initLearn, makeChoices, nextRound, roundOver, stageOf,
  type Answer, type LearnState,
} from '../lib/learn'
import { speak } from '../lib/speech'
import { rate, Rating } from '../lib/srs'
import type { StudyItem } from '../lib/types'
import { Bar, Icon } from '../ui'
import type { DeckCard } from './CardDeck'
import ItemDetails from './ItemDetails'

type Feedback =
  | { kind: 'choice'; picked: number; right: boolean }
  | { kind: 'written'; typed: string; result: 'right' | 'close' | 'wrong' | 'skip' }

/** A right answer moves on by itself after this long; a miss waits for 繼續. */
const AUTO_NEXT_MS = 900

/**
 * Quizlet-style learning: see the card, pick its meaning, then type the word.
 * Rounds of 7; misses come back next round. A card learned with no misses is
 * scheduled as Good, otherwise as Hard (and goes on the hard pile).
 */
export default function Learn({ cards, pool, onDone }: { cards: DeckCard[]; pool: StudyItem[]; onDone: () => void }) {
  const byId = useMemo(() => new Map(cards.map(c => [c.item.id, c])), [cards])
  const [state, setState] = useState<LearnState>(() => initLearn(cards.map(c => c.item), pool))
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [typed, setTyped] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const card = currentCard(state)
  const entry = card && byId.get(card.id)
  const stage = card && stageOf(card)
  const item = entry?.item
  // New options each time the card comes back, but stable while it is on screen.
  const choices = useMemo(() => item && stage === 'choice' ? makeChoices(item, pool) : null,
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [item?.id, stage, state.round])

  const submit = (a: Answer) => {
    if (!card || !entry) return
    const { state: next, learned } = answer(state, a)
    if (learned) void rate(entry.item.id, entry.unitId, learned.mistakes ? Rating.Hard : Rating.Good)
    setFeedback(null)
    setTyped('')
    setState(next)
  }

  // Right answers keep the pace up, like Quizlet: move on without a tap.
  const autoNext = feedback && ((feedback.kind === 'choice' && feedback.right) || (feedback.kind === 'written' && feedback.result === 'right'))
  useEffect(() => {
    if (!autoNext) return
    const t = setTimeout(() => submit('right'), AUTO_NEXT_MS)
    return () => clearTimeout(t)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [feedback])

  useEffect(() => { if (stage === 'written' && !feedback) inputRef.current?.focus() }, [stage, feedback, card?.id])

  // Like Quizlet, the term is read aloud when it appears (never the answer before it is typed).
  const term = item && item.kind !== 'grammar' ? termSpeech(item.text) : undefined
  useEffect(() => {
    if (term && (stage === 'intro' || stage === 'choice')) speak(term)
  }, [term, stage, state.round])

  const c = counts(state)
  const progress = (
    <>
      <Bar value={(c.learned + (card && stage !== 'intro' ? card.step / card.stages.length / 2 : 0)) / c.total} />
      <div className="muted small learn-meta">
        <span>第 {state.round} 輪</span>
        <span>學習中 {c.learning}</span>
        <span>已掌握 {c.learned} / {c.total}</span>
      </div>
    </>
  )

  if (finished(state)) {
    return (
      <div className="stack">
        {progress}
        <div className="card center">
          <Icon name="star" size={28} />
          <div className="h2">全部 {c.total} 張都記住了！</div>
          <div className="muted small">接下來讀讀看，這些字會在文章裡出現。</div>
        </div>
        <button className="btn primary" onClick={onDone}>開始閱讀</button>
      </div>
    )
  }

  if (roundOver(state)) {
    const right = state.results.filter(r => r.correct).length
    return (
      <div className="stack">
        {progress}
        <div className="card">
          <div className="h2">第 {state.round} 輪完成 · 答對 {right} / {state.results.length}</div>
          <div className="list">
            {state.results.map((r, i) => {
              const it = byId.get(r.id)!.item
              return (
                <div key={`${r.id}-${i}`} className="list-row">
                  <span className={r.correct ? 'result-mark right' : 'result-mark wrong'} aria-label={r.correct ? '答對' : '答錯'}>{r.correct ? '✓' : '✗'}</span>
                  <span className="grow">{itemTitle(it)}</span>
                  <span className="muted small">{it.zh}</span>
                </div>
              )
            })}
          </div>
        </div>
        <button className="btn primary" onClick={() => setState(nextRound(state))}>下一輪</button>
      </div>
    )
  }

  if (!card || !item) return null
  // Words read just the term; grammar has no speakable name, so it offers its example sentence instead.
  const example = item.kind === 'grammar' ? item.examples?.[0] : undefined
  const sound = term
    ? <button className="icon-btn" aria-label="聽發音" onClick={() => speak(term)}><Icon name="volume" /></button>
    : example && <button className="btn ghost small-btn" onClick={() => speak(example)}><Icon name="volume" size={18} /> 聽例句</button>

  return (
    <div className="stack">
      {progress}

      {stage === 'intro' && (
        <>
          <div className="flashcard">
            <span className="learn-tag">新卡片</span>
            <span className={`kind kind-${item.kind}`}>{kindLabel(item)}</span>
            <span className="fc-front">{itemTitle(item)}</span>
            {sound}
            <span className="fc-back"><ItemDetails item={item} /></span>
          </div>
          <button className="btn primary" onClick={() => submit('seen')}>記住了，開始練習</button>
        </>
      )}

      {stage === 'choice' && choices && (
        <>
          <div className="flashcard learn-prompt">
            <span className={`kind kind-${item.kind}`}>{kindLabel(item)}</span>
            <span className="fc-front">{itemTitle(item)}</span>
            {sound}
            <span className="muted small">選出正確的中文意思</span>
          </div>
          <div className="stack tight" role="group" aria-label="選項">
            {choices.options.map((o, i) => {
              const cls = feedback?.kind === 'choice'
                ? i === choices.answer ? 'right' : i === feedback.picked ? 'wrong' : ''
                : ''
              return (
                <button key={o} className={`option ${cls}`} disabled={!!feedback}
                  onClick={() => setFeedback({ kind: 'choice', picked: i, right: i === choices.answer })}>{o}</button>
              )
            })}
          </div>
          {feedback?.kind === 'choice' && (feedback.right
            ? <div className="feedback right">答對了！</div>
            : (
              <>
                <div className="feedback wrong">再看一次：{itemTitle(item)} = {item.zh}，下一輪會再考。</div>
                <button className="btn primary" onClick={() => submit('wrong')}>繼續</button>
              </>
            ))}
        </>
      )}

      {stage === 'written' && item.kind !== 'grammar' && (
        <>
          <div className="flashcard learn-prompt">
            <span className={`kind kind-${item.kind}`}>{kindLabel(item)}</span>
            <span className="fc-front zh-prompt">{item.zh}</span>
            <span className="muted small">{itemMeta(item)}</span>
            <span className="muted small">用英文寫出來</span>
          </div>
          {!feedback ? (
            <form className="stack tight" onSubmit={e => {
              e.preventDefault()
              if (!typed.trim()) return
              const result = checkWritten(typed, item.text)
              setFeedback({ kind: 'written', typed, result })
              if (result !== 'wrong') speak(termSpeech(item.text))
            }}>
              <input ref={inputRef} className="input learn-input" value={typed} aria-label="輸入英文"
                placeholder="Type the English" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
                onChange={e => setTyped(e.target.value)} />
              <div className="row gap">
                <button type="button" className="btn grow" onClick={() => setFeedback({ kind: 'written', typed: '', result: 'skip' })}>不知道</button>
                <button type="submit" className="btn primary grow" disabled={!typed.trim()}>檢查</button>
              </div>
            </form>
          ) : feedback.kind === 'written' && (
            <div className="stack tight">
              {feedback.result === 'right' && <div className="feedback right">答對了！{item.text}</div>}
              {feedback.result === 'close' && (
                <div className="feedback right">差一點！正確拼法是 <b>{item.text}</b></div>
              )}
              {(feedback.result === 'wrong' || feedback.result === 'skip') && (
                <>
                  <div className="feedback wrong">正確答案：<b>{item.text}</b></div>
                  {feedback.result === 'wrong' && <div className="muted small">你寫的：{feedback.typed}</div>}
                  {term && <button className="btn ghost" onClick={() => speak(term)}><Icon name="volume" /> 聽發音</button>}
                </>
              )}
              {feedback.result !== 'right' && (
                <div className="row gap">
                  {feedback.result === 'wrong' && (
                    <button className="btn grow" onClick={() => submit('right')}>其實我答對了</button>
                  )}
                  <button className="btn primary grow" onClick={() => submit(feedback.result === 'close' ? 'right' : 'wrong')}>繼續</button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
