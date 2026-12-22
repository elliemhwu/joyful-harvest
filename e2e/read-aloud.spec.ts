import { expect, test, type Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const FIXTURE = fileURLToPath(new URL('./fixtures/lesson.json', import.meta.url))
const S1 = 'We take care of every seed.'
const S2 = 'The harvest will be good.'

type Said = { text: string; rate: number }
type Win = { said: Said[]; utts: SpeechSynthesisUtterance[]; cancels: number; ended: () => void }

/** Replaces the phone's voice with a recorder; the test "finishes" each sentence itself. */
async function recordSpeech(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Win
    w.said = []; w.utts = []; w.cancels = 0
    const synth = window.speechSynthesis
    let playing: SpeechSynthesisUtterance | null = null
    Object.defineProperty(synth, 'speaking', { get: () => !!playing })
    synth.speak = u => {
      if (u.volume === 0) return
      playing = u
      w.utts.push(u)
      w.said.push({ text: u.text, rate: Math.round(u.rate * 100) / 100 })
    }
    synth.cancel = () => { w.cancels++; playing = null }
    w.ended = () => { playing = null }
  })
}
const said = (page: Page) => page.evaluate(() => (window as unknown as Win).said.map(s => `${s.text} @${s.rate}`))
/** The current sentence finishes on its own. */
const finish = (page: Page) => page.evaluate(() => {
  const w = window as unknown as Win
  w.ended()
  w.utts.at(-1)!.onend?.(new Event('end') as SpeechSynthesisEvent)
})

async function openReading(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '前往設定' }).click()
  await page.locator('input[type=file]').setInputFiles(FIXTURE)
  await page.getByRole('button', { name: '返回' }).click()
  await openUnit(page)
  await page.getByRole('button', { name: 'Paragraph 1' }).click()
  await page.getByRole('button', { name: '閱讀', exact: true }).click()
}

const bar = (page: Page) => page.getByRole('group', { name: '聽整段' })

/** 課程 → the lesson's page. */
async function openUnit(page: Page, title = 'Test Garden') {
  await page.getByRole('button', { name: '課程', exact: true }).click()
  await page.getByRole('button', { name: new RegExp(title) }).click()
}
test('聽整段 plays sentence by sentence, pauses, resumes, stops, and changes speed', async ({ page }) => {
  await recordSpeech(page)
  await openReading(page)
  const before = (await said(page)).length

  await bar(page).getByRole('button', { name: '播放整段' }).click()
  await expect.poll(async () => (await said(page)).slice(before)).toEqual([`${S1} @1`])
  await expect(page.locator('.sentence.now')).toContainText(S1)
  await expect(bar(page)).toContainText('第 1 / 2 句')

  // The first sentence ends by itself; the next one starts and is highlighted.
  await finish(page)
  await expect(page.locator('.sentence.now')).toContainText(S2)
  await expect(bar(page)).toContainText('第 2 / 2 句')

  // Pause stops the voice; play starts that sentence again.
  await bar(page).getByRole('button', { name: '暫停' }).click()
  await expect(bar(page)).toContainText('已暫停')
  await bar(page).getByRole('button', { name: '繼續播放' }).click()
  await expect.poll(async () => (await said(page)).slice(before)).toEqual([`${S1} @1`, `${S2} @1`, `${S2} @1`])

  // A slower speed restarts the current sentence at that speed and is remembered.
  await bar(page).getByRole('radio', { name: '0.6×' }).click()
  await expect.poll(async () => (await said(page)).at(-1)).toBe(`${S2} @0.6`)
  await expect(bar(page).getByRole('radio', { name: '0.6×' })).toHaveAttribute('aria-checked', 'true')

  // The last sentence ending finishes the paragraph.
  await finish(page)
  await expect(bar(page)).toContainText('聽整段')
  await expect(page.locator('.sentence.now')).toHaveCount(0)

  // Stop goes back to the start.
  await bar(page).getByRole('button', { name: '播放整段' }).click()
  await expect.poll(async () => (await said(page)).at(-1)).toBe(`${S1} @0.6`)
  await bar(page).getByRole('button', { name: '停止' }).click()
  await expect(bar(page).getByRole('button', { name: '播放整段' })).toBeVisible()
  await expect(page.locator('.sentence.now')).toHaveCount(0)
})

test('leaving the page stops reading', async ({ page }) => {
  await recordSpeech(page)
  await openReading(page)
  await bar(page).getByRole('button', { name: '播放整段' }).click()
  await expect(page.locator('.sentence.now')).toContainText(S1)
  const cancels = await page.evaluate(() => (window as unknown as Win).cancels)

  await page.getByRole('button', { name: '返回' }).click()
  await expect(page.getByRole('button', { name: 'Paragraph 1' })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as Win).cancels)).toBeGreaterThan(cancels)
  // Nothing more is read after leaving, even if the old sentence reports that it ended.
  const count = (await said(page)).length
  await finish(page)
  await page.waitForTimeout(200)
  expect((await said(page)).length).toBe(count)
})

test('tapping a word to hear it pauses the paragraph', async ({ page }) => {
  await recordSpeech(page)
  await openReading(page)
  await bar(page).getByRole('button', { name: '播放整段' }).click()
  await expect(page.locator('.sentence.now')).toContainText(S1)
  await page.locator('.reading').getByText('harvest', { exact: true }).click()
  await page.getByRole('button', { name: '發音' }).click()
  // The word card stands in the player's place until it is closed.
  await page.getByRole('button', { name: '關閉' }).click()
  await expect(bar(page)).toContainText('已暫停')
  await expect.poll(async () => (await said(page)).at(-1)).toBe('harvest @0.9')
})
