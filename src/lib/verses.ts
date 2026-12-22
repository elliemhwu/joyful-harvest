/** Encouragement to work hard and keep going, from the 和合本 (checked against bible.fhl.net). */
export interface Verse { text: string; ref: string }

/** The verse the app is named after: every finished piece of study ends with it. */
export const MAIN_VERSE: Verse = { text: '流淚撒種的，必歡呼收割。', ref: '詩篇 126:5' }

export const VERSES: Verse[] = [
  { text: '我們行善，不可喪志；若不灰心，到了時候就要收成。', ref: '加拉太書 6:9' },
  { text: '我靠著那加給我力量的，凡事都能做。', ref: '腓立比書 4:13' },
  { text: '那等候耶和華的必重新得力。他們必如鷹展翅上騰；他們奔跑卻不困倦，行走卻不疲乏。', ref: '以賽亞書 40:31' },
  { text: '你當剛強壯膽！不要懼怕，也不要驚惶；因為你無論往哪裡去，耶和華你的神必與你同在。', ref: '約書亞記 1:9' },
  { text: '你們的勞苦在主裡面不是徒然的。', ref: '哥林多前書 15:58' },
  { text: '患難生忍耐，忍耐生老練，老練生盼望。', ref: '羅馬書 5:3-4' },
  { text: '忍耐也當成功，使你們成全、完備，毫無缺欠。', ref: '雅各書 1:4' },
  { text: '無論做甚麼，都要從心裡做，像是給主做的，不是給人做的。', ref: '歌羅西書 3:23' },
  { text: '忘記背後，努力面前的，向著標竿直跑。', ref: '腓立比書 3:13-14' },
  { text: '你所做的，要交託耶和華，你所謀的，就必成立。', ref: '箴言 16:3' },
  { text: '我的幫助從造天地的耶和華而來。', ref: '詩篇 121:2' },
  { text: '神賜給我們，不是膽怯的心，乃是剛強、仁愛、謹守的心。', ref: '提摩太後書 1:7' },
  { text: '你不要害怕，因為我與你同在；不要驚惶，因為我是你的神。我必堅固你，我必幫助你。', ref: '以賽亞書 41:10' },
  { text: '存心忍耐，奔那擺在我們前頭的路程。', ref: '希伯來書 12:1' },
  { text: '凡勞苦擔重擔的人可以到我這裡來，我就使你們得安息。', ref: '馬太福音 11:28' },
  { text: '你們中間若有缺少智慧的，應當求那厚賜與眾人、也不斥責人的神，主就必賜給他。', ref: '雅各書 1:5' },
  { text: '我的恩典夠你用的，因為我的能力是在人的軟弱上顯得完全。', ref: '哥林多後書 12:9' },
]

const PLACES = ['home', 'cards', 'exam', 'grammar', 'unit', 'tests', 'mock', 'result', 'hard', 'rewards', 'empty'] as const
export type VersePlace = typeof PLACES[number]

/** Changes every day, and differs from place to place on the same day. */
export function verseFor(place: VersePlace, now = new Date()): Verse {
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000)
  return VERSES[(day + PLACES.indexOf(place)) % VERSES.length]
}
