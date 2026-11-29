import { CATEGORIES, type RewardGoal, type UnitCategory } from './types'

export interface Stats {
  streak: number
  paragraphsDone: number
  wordsMastered: number
  /** Finished units per category; rewards count units, never specific ones. */
  unitsDone: Record<UnitCategory, number>
}

/** Old configs named one unit ("unit 4 finished"); that now means the 1st 課文 unit. */
export function normalizeGoal(goal: RewardGoal): Exclude<RewardGoal, { type: 'unitComplete' }> {
  return goal.type === 'unitComplete' ? { type: 'unitsComplete', category: 'textbook', count: 1 } : goal
}

const ratio = (have: number, need: number, unit: string) =>
  ({ value: Math.min(1, have / need), label: `${Math.min(have, need)} / ${need} ${unit}` })

/** 0..1 progress toward a goal, for "next up" progress bars. */
export function goalProgress(goal: RewardGoal, s: Stats): { value: number; label: string } {
  const g = normalizeGoal(goal)
  switch (g.type) {
    case 'streak': return ratio(s.streak, g.days, '天')
    case 'paragraphs': return ratio(s.paragraphsDone, g.count, '段')
    case 'wordsMastered': return ratio(s.wordsMastered, g.count, '字')
    case 'unitsComplete': return ratio(s.unitsDone[g.category] ?? 0, g.count, g.category === 'textbook' ? '課' : '篇')
  }
}

export function goalText(goal: RewardGoal) {
  const g = normalizeGoal(goal)
  switch (g.type) {
    case 'streak': return `連續學習 ${g.days} 天`
    case 'paragraphs': return `完成 ${g.count} 個段落`
    case 'wordsMastered': return `收割 ${g.count} 個單字`
    case 'unitsComplete': return g.category === 'textbook'
      ? `完成第 ${g.count} 個${CATEGORIES.textbook}單元`
      : `完成 ${g.count} 篇${CATEGORIES.magazine}`
  }
}
