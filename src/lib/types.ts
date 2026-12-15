// Content packs are authored in tutor mode (later: AI-assisted) and downloaded
// to the student's phone. Everything a student sees offline lives in a pack.

export type Level = 1 | 2 | 3 | 4 | 5 | 6

export interface LexItem {
  id: string
  kind: 'word' | 'phrase'
  text: string
  pos?: string
  zh: string
  level?: Level
  /** Highlighted by the textbook itself: always shown, part of exam review. */
  official?: boolean
  example?: string
  /** The example's 中文, shown on the card and in the quiz after answering. */
  exampleZh?: string
  /** Irregular forms, e.g. "stole, stolen" or "pl. identities". */
  forms?: string
  /** Collocations, word parts, or a tip from the tutor, e.g. "ask for guidance 尋求指引". */
  note?: string
}

/**
 * A school-exam style 4-choice question in English (like the 段考's 文法選擇 or 閱讀測驗).
 * `explain` (中文) says why the answer is right; it shows after answering.
 */
export interface ExamQuestion {
  id: string
  /** English. A blank is written as "___". */
  prompt: string
  options: string[]
  /** Index into options (0-based). */
  answer: number
  explain?: string
  /** 中文 of the completed sentence (grammar drills). */
  zh?: string
}

export interface GrammarPoint {
  id: string
  kind: 'grammar'
  name: string
  pattern: string
  zh: string
  examples?: string[]
  /** 中文 for each example, in the same order. */
  examplesZh?: string[]
  official?: boolean
  /** A short memory tip. */
  note?: string
  /** 4–6 exam-style fill-in questions on this point, for 文法 practice and 模擬小考. */
  drills?: ExamQuestion[]
}

export type StudyItem = LexItem | GrammarPoint

export interface Mark {
  /** Exact text in the sentence to highlight. */
  text: string
  ref: string
  /** Which occurrence of `text` in the sentence (1-based), default 1. */
  nth?: number
}

export interface Sentence {
  id: string
  text: string
  zh: string
  marks?: Mark[]
}

export type Question =
  | { id: string; type: 'choice'; prompt: string; options: string[]; answer: number }
  | { id: string; type: 'order'; prompt: string; chunks: string[] }

export interface Paragraph {
  id: string
  sentences: Sentence[]
  /** Items to memorize before reading, in card order. */
  cards: string[]
  questions?: Question[]
  /** Where this part comes from when one article runs over several days, e.g. "10.12". */
  label?: string
}

export type UnitCategory = 'textbook' | 'magazine'

export const CATEGORIES: Record<UnitCategory, string> = { textbook: '課文', magazine: '課外閱讀' }

export interface Unit {
  id: string
  version: number
  title: string
  titleZh?: string
  /** Groups units on the home screen; missing means textbook. */
  category?: UnitCategory
  items: LexItem[]
  grammar: GrammarPoint[]
  paragraphs: Paragraph[]
  /**
   * Exam-style reading questions on the whole text (main idea, detail, inference, NOT/CANNOT,
   * word in context, the writer's purpose), for 閱讀練習 and the 閱讀測驗 part of 模擬小考.
   */
  reading?: ExamQuestion[]
  /**
   * How she meets the unit. 'learn' (default): learn first, then the questions feel easy —
   * 單字 → 文法 → 閱讀 → 檢測. 'challenge': questions first as a challenge (直接挑戰),
   * then go back to learn what she missed. Challenge units are listed after the others.
   */
  flow?: 'learn' | 'challenge'
}

export interface PackManifest {
  units: { id: string; version: number; url: string; title: string }[]
  rewards?: { version: number; url: string }
}

// Rewards are configured by the tutor; the phone only checks goals.
export type RewardGoal =
  | { type: 'streak'; days: number }
  | { type: 'paragraphs'; count: number }
  | { type: 'unitsComplete'; category: UnitCategory; count: number }
  | { type: 'wordsMastered'; count: number }
  /** Legacy (rewards v2): one named unit. Read as "1st 課文 unit finished". */
  | { type: 'unitComplete'; unitId: string }

export interface Reward {
  id: string
  title: string
  /** Tabler-style icon name, rendered as an emoji-free glyph by the app. */
  icon: string
  kind: 'tutor' | 'theme'
  themeId?: string
  goal: RewardGoal
  note?: string
}

export interface RewardsConfig {
  version: number
  rewards: Reward[]
}
