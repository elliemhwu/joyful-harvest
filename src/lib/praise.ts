import type { DayRow } from './db'
import { todayKey } from './db'

/** A day counts as studied with any card or paragraph finished, or five minutes of practice. */
export const studied = (d: DayRow) => d.cards + d.paragraphs > 0 || (d.seconds ?? 0) >= 300

/** Days in a row ending today, with no gaps: what we tell her must be exactly true. */
export function daysInARow(dates: Iterable<string>, now = new Date()): number {
  const set = new Set(dates)
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let n = 0
  while (set.has(todayKey(day))) { n++; day.setDate(day.getDate() - 1) }
  return n
}

/** Up to two short lines about today and the last days, from what she really did. */
export function praiseLines(days: DayRow[], now = new Date()): string[] {
  const lines: string[] = []
  const minutes = Math.floor((days.find(d => d.date === todayKey(now))?.seconds ?? 0) / 60)
  if (minutes >= 30) lines.push(`你今天太棒了！總共學習了 ${minutes} 分鐘！`)
  else if (minutes >= 10) lines.push(`你今天學習了 ${minutes} 分鐘，做得很好！`)
  else if (minutes >= 1) lines.push(`今天學習了 ${minutes} 分鐘，繼續加油！`)

  const ten = daysInARow(days.filter(d => (d.seconds ?? 0) >= 600).map(d => d.date), now)
  const any = daysInARow(days.filter(studied).map(d => d.date), now)
  if (ten >= 2) lines.push(`你連續 ${ten} 天學習了 10 分鐘！一定會進步的！`)
  else if (any >= 2) lines.push(`你連續 ${any} 天都有學習！一定會進步的！`)
  return lines
}
