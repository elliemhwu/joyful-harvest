import { itemMeta } from '../lib/content'
import type { StudyItem } from '../lib/types'

/** The back of a card: meaning first, then forms and notes as small separate lines. */
export default function ItemDetails({ item, examples = true, zh = true }: { item: StudyItem; examples?: boolean; zh?: boolean }) {
  if (item.kind === 'grammar') {
    return (
      <>
        <span className="pattern">{item.pattern}</span>
        {zh && <span>{item.zh}</span>}
        {item.note && <span className="item-extra"><span className="extra-label">記法</span>{item.note}</span>}
        {examples && item.examples?.map((ex, i) => (
          <span key={ex} className="example">{ex}{zh && item.examplesZh?.[i] && <span className="example-zh">{item.examplesZh[i]}</span>}</span>
        ))}
      </>
    )
  }
  return (
    <>
      <span className="muted small">{itemMeta(item)}</span>
      {zh && <span className="zh">{item.zh}</span>}
      {item.forms && <span className="item-extra"><span className="extra-label">變化</span>{item.forms}</span>}
      {item.note && <span className="item-extra"><span className="extra-label">註</span>{item.note}</span>}
      {examples && item.example && (
        <span className="example">{item.example}{zh && item.exampleZh && <span className="example-zh">{item.exampleZh}</span>}</span>
      )}
    </>
  )
}
