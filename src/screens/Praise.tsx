import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, type ReactNode } from 'react'
import { db } from '../lib/db'
import { praiseLines } from '../lib/praise'
import { flushStudyTime } from '../lib/studyTime'
import { MAIN_VERSE, verseFor, type VersePlace } from '../lib/verses'
import { Icon } from '../ui'

/** Chinese wraps between any two characters; this keeps each clause together and wraps after punctuation. */
function Clauses({ text }: { text: string }) {
  return <>{(text.match(/[^，；。！]+[，；。！]*/g) ?? [text]).map((c, i) => <span key={i} className="clause">{c}</span>)}</>
}

/** A Bible verse; without `at`, always 詩篇 126:5. */
export function VerseLine({ at }: { at?: VersePlace }) {
  const v = at ? verseFor(at) : MAIN_VERSE
  return <p className="verse"><Clauses text={v.text} /><span className="verse-ref">{v.ref}</span></p>
}

/** 「你今天學習了 12 分鐘，做得很好！」 and days in a row. */
export function PraiseLines() {
  useEffect(() => { flushStudyTime() }, [])
  const lines = useLiveQuery(() => db.days.toArray().then(d => praiseLines(d)))
  if (!lines?.length) return null
  return <div className="praise">{lines.map(l => <div key={l}><Clauses text={l} /></div>)}</div>
}

/** The end of any piece of study. */
export default function Done({ title, facts, children }: { title: string; facts?: string; children?: ReactNode }) {
  return (
    <div className="card center done">
      <span className="big-stamp"><Icon name="check" size={40} /></span>
      <div className="h2">{title}</div>
      {facts && <div className="muted">{facts}</div>}
      <PraiseLines />
      <VerseLine />
      {children}
    </div>
  )
}
