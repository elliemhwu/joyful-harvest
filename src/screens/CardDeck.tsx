import { useState } from 'react'
import type { Grade } from 'ts-fsrs'
import { itemTitle, kindLabel, termSpeech } from '../lib/content'
import { speak } from '../lib/speech'
import { rate, Rating } from '../lib/srs'
import type { StudyItem } from '../lib/types'
import { Bar, Icon } from '../ui'
import ItemDetails from './ItemDetails'

export interface DeckCard { item: StudyItem; unitId: string }

const GRADES: { grade: Grade; label: string; sub: string }[] = [
  { grade: Rating.Again, label: '再一次', sub: '這輪最後' },
  { grade: Rating.Hard, label: '有點難', sub: '放進難字卡' },
  { grade: Rating.Good, label: '記得', sub: 'Good' },
  { grade: Rating.Easy, label: '太簡單', sub: 'Easy' },
]

/**
 * Flashcards with spaced repetition. "Again" cards come back at the end of this
 * round; "Hard" cards also go on the unit's hard pile for focused review.
 */
export default function CardDeck({ cards, onDone }: { cards: DeckCard[]; onDone: () => void }) {
  const [queue, setQueue] = useState(cards)
  const [flipped, setFlipped] = useState(false)
  const [finished, setFinished] = useState(0)
  const [again, setAgain] = useState<Set<string>>(new Set())
  const current = queue[0]

  if (!current) return null
  const { item } = current

  const answer = async (grade: Grade) => {
    await rate(item.id, current.unitId, grade)
    const rest = queue.slice(1)
    const next = grade === Rating.Again ? [...rest, current] : rest
    if (grade !== Rating.Again) setFinished(f => f + 1)
    setAgain(prev => {
      const s = new Set(prev)
      if (grade === Rating.Again) s.add(item.id)
      else s.delete(item.id)
      return s
    })
    setFlipped(false)
    if (next.length === 0) onDone()
    else setQueue(next)
  }

  // Words read just the term; grammar has no speakable name, so it reads its example sentence.
  const say = item.kind === 'grammar' ? item.examples?.[0] : termSpeech(item.text)

  return (
    <div className="stack">
      <Bar value={finished / cards.length} />
      <div className="muted small">
        {finished} / {cards.length} cards{again.size > 0 && ` · ${again.size} 張再一次`}
      </div>

      <button className={`flashcard ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped(f => !f)}>
        <span className={`kind kind-${item.kind}`}>{kindLabel(item)}</span>
        <span className="fc-front">{itemTitle(item)}</span>
        {!flipped && <span className="muted small">點一下看答案</span>}
        {flipped && <span className="fc-back"><ItemDetails item={item} /></span>}
      </button>

      {say && (
        <button className="btn ghost" onClick={() => speak(say)}><Icon name="volume" /> {item.kind === 'grammar' ? '聽例句' : '聽發音'}</button>
      )}

      {flipped ? (
        <div className="grades">
          {GRADES.map(g => (
            <button key={g.grade} className="grade" onClick={() => answer(g.grade)}>
              <span>{g.label}</span><span className="muted small">{g.sub}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="row gap">
          <button className="btn grow" onClick={() => answer(Rating.Good)}><Icon name="check" size={18} /> 記得</button>
          <button className="btn primary grow" onClick={() => setFlipped(true)}>看答案</button>
        </div>
      )}
    </div>
  )
}

