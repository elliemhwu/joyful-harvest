import { categoryOf } from './content'
import { db, getRewardsConfig } from './db'
import { goalProgress, type Stats } from './goals'
import { studied } from './praise'
import { isMastered } from './srs'
import { computeStreak } from './streak'
import type { Reward } from './types'

export { goalProgress, goalText, normalizeGoal, type Stats } from './goals'

export async function getStats(): Promise<Stats> {
  const [days, paragraphs, cards, units] = await Promise.all([
    db.days.toArray(),
    db.paragraphs.toArray(),
    db.cards.toArray(),
    db.units.toArray(),
  ])
  const done = new Set(paragraphs.map(p => p.id))
  const unitsDone = { textbook: 0, magazine: 0 }
  for (const u of units) {
    if (u.data.paragraphs.length && u.data.paragraphs.every(p => done.has(p.id))) unitsDone[categoryOf(u.data)]++
  }
  return {
    streak: computeStreak(days.filter(studied).map(d => d.date)),
    paragraphsDone: done.size,
    wordsMastered: cards.filter(isMastered).length,
    unitsDone,
  }
}

/** Checks the tutor's reward config and records anything newly earned. */
export async function checkRewards(): Promise<Reward[]> {
  const [config, stats, earned] = await Promise.all([getRewardsConfig(), getStats(), db.earned.toArray()])
  const have = new Set(earned.map(e => e.rewardId))
  const fresh = config.rewards.filter(r => !have.has(r.id) && goalProgress(r.goal, stats).value >= 1)
  if (fresh.length) {
    const now = Date.now()
    await db.earned.bulkPut(fresh.map(r => ({ rewardId: r.id, earnedAt: now })))
  }
  return fresh
}
