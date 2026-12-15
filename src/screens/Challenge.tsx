import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useApp } from '../App'
import { challengeKey, db, getKv, setKv, type ChallengeBest } from '../lib/db'
import { challengePaper } from '../lib/practice'
import type { GrammarPoint } from '../lib/types'
import { Icon, TopBar } from '../ui'
import { GrammarPractice } from './Grammar'
import { Paper } from './MockExam'

/**
 * 直接挑戰: a unit's grammar and reading questions first, without studying.
 * Afterwards she goes back to learn: the grammar she missed, then the text paragraph by paragraph.
 */
export default function Challenge({ unitId }: { unitId: string }) {
  const { go } = useApp()
  const unit = useLiveQuery(() => db.units.get(unitId), [unitId])?.data
  const [round, setRound] = useState(0)
  const [missed, setMissed] = useState<GrammarPoint[] | null>(null)
  const [relearn, setRelearn] = useState(false)
  // A new paper only when she starts another round, not when the unit record refreshes.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const paper = useMemo(() => (unit ? challengePaper(unit) : null), [unit?.id, round])

  if (!unit || !paper) return null
  const back = () => go({ name: 'home' })

  const handIn = async (score: number, total: number, answers: Record<number, number>) => {
    const wrong = new Set(paper.flatMap(s => s.questions).filter(q => q.drill && answers[q.n] !== q.answer).map(q => q.drill!.grammarId))
    setMissed(unit.grammar.filter(g => wrong.has(g.id)))
    const prev = await getKv<ChallengeBest | null>(challengeKey(unitId), null)
    if (!prev || score > prev.best) await setKv(challengeKey(unitId), { best: score, total })
  }

  // The marked paper stays mounted (hidden) while she relearns, so 回到結果 comes back to it.
  return (
    <>
    {relearn && missed && (
      <div className="stack">
        <TopBar onBack={() => setRelearn(false)} title="回頭學文法" />
        <GrammarPractice points={missed.map(point => ({ unitId, point }))} doneLabel="回到結果"
          onDone={() => { setRelearn(false); window.scrollTo(0, 0) }} />
      </div>
    )}
    <div style={{ display: relearn ? 'none' : undefined }}>
      <Paper key={round} paper={paper} minutes={null} onExit={back} title={`挑戰：${unit.title}`} onHandIn={handIn}
        after={<>
          <div className="muted small">回頭學習：先看錯的文法，再一段一段讀課文。</div>
          {missed && missed.length > 0 && (
            <button className="btn primary" onClick={() => { setRelearn(true); window.scrollTo(0, 0) }}>
              <Icon name="pencil" size={18} /> 回頭學文法（{missed.length} 個）
            </button>
          )}
          <button className="btn" onClick={() => go({ name: 'session', unitId, paragraphId: unit.paragraphs[0].id, step: 'read' })}>
            <Icon name="book" size={18} /> 回頭讀課文
          </button>
          <button className="btn ghost" onClick={() => { setMissed(null); setRound(r => r + 1) }}>再挑戰一次</button>
        </>} />
    </div>
    </>
  )
}
