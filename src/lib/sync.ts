import { parseLessonJson } from './validate'
import { db, setKv } from './db'
import { HARD_PREFIX } from './srs'
import type { RewardsConfig, Unit } from './types'

// Units and rewards arrive only as files from the tutor for now. Automatic
// updates come back once there is an online database.

/** Deletes units and their progress from this phone. */
export async function removeUnits(unitIds: string[]) {
  await db.transaction('rw', [db.units, db.cards, db.paragraphs, db.kv], async () => {
    await db.units.bulkDelete(unitIds)
    await db.cards.where('unitId').anyOf(unitIds).delete()
    await db.paragraphs.where('unitId').anyOf(unitIds).delete()
    await db.kv.bulkDelete(unitIds.map(id => HARD_PREFIX + id))
  })
}

/** Archives units (hidden everywhere but Settings, records kept) or brings them back. */
export async function setArchived(unitIds: string[], archived: boolean) {
  const archivedAt = archived ? Date.now() : undefined
  await db.units.bulkUpdate(unitIds.map(key => ({ key, changes: { archivedAt } })))
}

const isUnit = (u: unknown): u is Unit =>
  !!u && typeof (u as Unit).id === 'string' && Array.isArray((u as Unit).paragraphs)
const isRewards = (r: unknown): r is RewardsConfig => !!r && Array.isArray((r as RewardsConfig).rewards)

/**
 * A file sent by AirDrop / Quick Share / LINE: one unit, a rewards config, or the
 * tutor's export of several units ({ units, rewards? }).
 */
export async function importFile(file: File): Promise<string> {
  const json = parseLessonJson(await file.text()) as Record<string, unknown>
  const units: unknown[] = Array.isArray(json.units) ? json.units : isUnit(json) ? [json] : []
  const rewards = isRewards(json) ? json : isRewards(json.rewards) ? json.rewards : null
  if (units.length === 0 && !rewards) throw new Error('這不是 Joyful Harvest 的檔案')
  if (!units.every(isUnit)) throw new Error('檔案裡有單元格式不對')

  await db.transaction('rw', [db.units, db.kv], async () => {
    const savedAt = Date.now()
    await db.units.bulkPut(units.map(u => ({ id: u.id, version: u.version, data: u, savedAt })))
    if (rewards) await setKv('rewards', rewards)
  })
  const parts = units.length ? [`已匯入 ${units.length} 個單元：${units.map(u => u.title).join('、')}`] : []
  if (rewards) parts.push('已更新獎勵設定')
  return parts.join('；')
}
