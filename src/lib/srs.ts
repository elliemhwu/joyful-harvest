import { createEmptyCard, fsrs, Rating, State, type Grade } from 'ts-fsrs'
import { activeUnits, db, getKv, logActivity, setKv, type CardRow } from './db'

const scheduler = fsrs({ enable_fuzz: true })

export { Rating }

export async function rate(itemId: string, unitId: string, grade: Grade) {
  const now = new Date()
  const existing = await db.cards.get(itemId)
  const { card } = scheduler.next(existing ?? createEmptyCard(now), now, grade)
  await db.cards.put({ ...card, itemId, unitId })
  await logActivity('cards')
  // "Hard" puts a card on the unit's hard pile; remembering it anywhere takes it off.
  if (grade === Rating.Hard) await setHard(unitId, itemId, true)
  else if (grade === Rating.Good || grade === Rating.Easy) await setHard(unitId, itemId, false)
}

/** Cards due now, leaving out archived units. */
export async function dueCards(now = new Date()): Promise<CardRow[]> {
  const [due, units] = await Promise.all([db.cards.where('due').belowOrEqual(now).toArray(), activeUnits()])
  const active = new Set(units.map(u => u.id))
  return due.filter(c => active.has(c.unitId))
}

/** A word counts as harvested once it survives a week+ between reviews. */
export function isMastered(card: CardRow) {
  return card.state === State.Review && card.stability >= 7
}

export const HARD_PREFIX = 'hard:'

export function hardItems(unitId: string) {
  return getKv<string[]>(HARD_PREFIX + unitId, [])
}

/** The ☆ on a flashcard: puts a card on (or takes it off) its unit's 生難字 pile. */
export async function setHard(unitId: string, itemId: string, on: boolean) {
  const ids = await hardItems(unitId)
  const has = ids.includes(itemId)
  if (on && !has) await setKv(HARD_PREFIX + unitId, [...ids, itemId])
  if (!on && has) await setKv(HARD_PREFIX + unitId, ids.filter(id => id !== itemId))
}

/** Records one answer to a grammar drill, for 每日文法 to bring back the ones she missed. */
export async function recordDrill(unitId: string, grammarId: string, drillId: string, right: boolean) {
  const id = `${unitId}:${drillId}`
  await db.transaction('rw', db.drills, async () => {
    const row = (await db.drills.get(id)) ?? { id, unitId, grammarId, right: 0, wrong: 0, lastRight: right, at: 0 }
    await db.drills.put({ ...row, right: row.right + (right ? 1 : 0), wrong: row.wrong + (right ? 0 : 1), lastRight: right, at: Date.now() })
  })
}
