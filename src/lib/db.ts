import Dexie, { type EntityTable } from 'dexie'
import type { Card } from 'ts-fsrs'
import type { RewardsConfig, Unit } from './types'

// Every record is per-student on this device. When accounts arrive, these
// rows sync up as-is with a studentId attached server-side.

/** archivedAt: put away after the exam — hidden from study, reviews and quizzes, but its records stay. */
export interface StoredUnit { id: string; version: number; data: Unit; savedAt: number; archivedAt?: number }
export interface CardRow extends Card { itemId: string; unitId: string }
export interface ParagraphRow { id: string; unitId: string; completedAt: number; score?: number; taps?: number }
export interface DayRow {
  date: string; cards: number; paragraphs: number
  /** Time spent on study screens. */
  seconds?: number
}
export interface EarnedRow { rewardId: string; earnedAt: number; redeemedAt?: number }
export interface KnownRow { itemId: string }
/** How she has done on one grammar drill (id = unitId:drillId). */
export interface DrillRow { id: string; unitId: string; grammarId: string; right: number; wrong: number; lastRight: boolean; at: number }
export interface KvRow { key: string; value: unknown }

export const db = new Dexie('harvest') as Dexie & {
  units: EntityTable<StoredUnit, 'id'>
  cards: EntityTable<CardRow, 'itemId'>
  paragraphs: EntityTable<ParagraphRow, 'id'>
  days: EntityTable<DayRow, 'date'>
  earned: EntityTable<EarnedRow, 'rewardId'>
  known: EntityTable<KnownRow, 'itemId'>
  kv: EntityTable<KvRow, 'key'>
  drills: EntityTable<DrillRow, 'id'>
}

db.version(1).stores({
  units: 'id',
  cards: 'itemId, unitId, due',
  paragraphs: 'id, unitId',
  days: 'date',
  earned: 'rewardId',
  known: 'itemId',
  kv: 'key',
})
db.version(2).stores({ drills: 'id, grammarId' })

/** Units the student is studying now (not archived). */
export function activeUnits() {
  return db.units.filter(u => !u.archivedAt).toArray()
}

export interface Settings {
  name: string
  theme: string
  level: number
  /** 快讀長度, 1 (shortest) to 5 (any length). */
  speedLength: number
}

export const DEFAULT_SETTINGS: Settings = { name: '', theme: 'matcha', level: 2, speedLength: 3 }

export async function getKv<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key)
  return row ? (row.value as T) : fallback
}

export function setKv(key: string, value: unknown) {
  return db.kv.put({ key, value })
}

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await getKv<Partial<Settings>>('settings', {})) }
}

export async function updateSettings(patch: Partial<Settings>) {
  await setKv('settings', { ...(await getSettings()), ...patch })
}

export function getRewardsConfig() {
  return getKv<RewardsConfig>('rewards', { version: 0, rewards: [] })
}

export function todayKey(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export async function logActivity(kind: 'cards' | 'paragraphs', amount = 1) {
  const date = todayKey()
  await db.transaction('rw', db.days, async () => {
    const row = (await db.days.get(date)) ?? { date, cards: 0, paragraphs: 0 }
    row[kind] += amount
    await db.days.put(row)
  })
}

// Persistent storage keeps iOS/Android from evicting her packs and progress.
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist()
    }
  } catch {
    // Not supported: data still works, it's just evictable.
  }
}

export type DailyKind = 'words' | 'grammar' | 'speed'
export const dailyKey = (kind: DailyKind, date = todayKey()) => `daily:${kind}:${date}`

/** How many rounds of 每日單字 / 每日文法 / 每日快讀 she has finished today. */
export const dailyDone = (kind: DailyKind) => getKv<number>(dailyKey(kind), 0)

/** Best score of a unit's 直接挑戰, or of its whole-article 閱讀測驗. */
export interface ChallengeBest { best: number; total: number }
export const readingKey = (unitId: string) => `reading:${unitId}`
export const challengeKey = (unitId: string) => `challenge:${unitId}`
