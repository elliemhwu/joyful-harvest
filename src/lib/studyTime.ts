import { db, todayKey } from './db'

const TICK = 5_000
/** Long enough to read a passage without touching the screen; after that she has probably left. */
export const IDLE = 120_000

let pending = 0

/** Writes the time counted so far to today's row. */
export async function flushStudyTime() {
  const seconds = Math.round(pending / 1000)
  if (!seconds) return
  pending = 0
  const date = todayKey()
  await db.transaction('rw', db.days, async () => {
    const row = (await db.days.get(date)) ?? { date, cards: 0, paragraphs: 0 }
    row.seconds = (row.seconds ?? 0) + seconds
    await db.days.put(row)
  })
}

/** Counts study time while a study screen is open, on screen and in use (or reading aloud). Returns stop. */
export function trackStudyTime(): () => void {
  let last = Date.now()
  let touched = last
  const touch = () => { touched = Date.now() }
  const count = () => {
    const now = Date.now()
    const active = now - touched < IDLE || (window.speechSynthesis?.speaking ?? false)
    // A long gap means the phone slept: don't count it.
    if (document.visibilityState === 'visible' && active && now - last < TICK * 3) pending += now - last
    last = now
  }
  const tick = () => { count(); if (pending >= 15_000) flushStudyTime() }
  const hide = () => {
    if (document.visibilityState === 'hidden') flushStudyTime()
    else { last = Date.now(); touch() }
  }
  const events = ['pointerdown', 'keydown', 'scroll'] as const
  events.forEach(e => window.addEventListener(e, touch, { passive: true }))
  document.addEventListener('visibilitychange', hide)
  const timer = setInterval(tick, TICK)
  return () => {
    clearInterval(timer)
    events.forEach(e => window.removeEventListener(e, touch))
    document.removeEventListener('visibilitychange', hide)
    count()
    flushStudyTime()
  }
}
