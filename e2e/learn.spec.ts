import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const FIXTURE = fileURLToPath(new URL('./fixtures/lesson.json', import.meta.url))
const unit = JSON.parse(readFileSync(FIXTURE, 'utf8')).units[0]
const items: { text?: string; name?: string; zh: string }[] = [...unit.items, ...unit.grammar]
const zhOf = (title: string) => items.find(i => (i.text ?? i.name) === title)!.zh
const textOf = (zh: string) => items.find(i => i.zh === zh)!.text!

async function importLesson(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '前往設定' }).click()
  await page.locator('input[type=file]').setInputFiles(FIXTURE)
  await page.getByRole('button', { name: '返回' }).click()
  await expect(page.getByText('Test Garden 測試花園')).toBeVisible()
  await page.getByRole('button', { name: '開始撒種 Start' }).click()
}

type Plan = {
  /** What to type for a word instead of the right answer (first time it is asked). */
  type?: Record<string, string>
  /** Wrong multiple-choice pick for these terms (first time). */
  missChoice?: string[]
  /** Return at the first round summary instead of carrying on. */
  stopAtSummary?: boolean
}

/** Answers whatever the Learn screen asks until everything is learned (or the first summary). */
async function learn(page: Page, plan: Plan = {}) {
  const seen = { intro: 0, choice: 0, written: 0, rounds: 1 }
  const once = new Set<string>()
  const first = (key: string) => !once.has(key) && !!once.add(key)

  for (let guard = 0; guard < 60; guard++) {
    const intro = page.getByRole('button', { name: '記住了，開始練習' })
    const options = page.getByRole('group', { name: '選項' })
    const input = page.getByRole('textbox', { name: '輸入英文' })
    const nextRound = page.getByRole('button', { name: '下一輪' })
    const done = page.getByRole('button', { name: '開始閱讀' })
    await expect(intro.or(options).or(input).or(nextRound).or(done).first()).toBeVisible()

    if (await done.isVisible()) return seen
    if (await nextRound.isVisible()) {
      if (plan.stopAtSummary) return seen
      seen.rounds++
      await nextRound.click()
    } else if (await intro.isVisible()) {
      seen.intro++
      await intro.click()
    } else if (await options.isVisible()) {
      seen.choice++
      const term = (await page.locator('.fc-front').textContent())!.trim()
      const right = zhOf(term)
      if (plan.missChoice?.includes(term) && first(`choice:${term}`)) {
        const labels = await options.getByRole('button').allTextContents()
        await options.getByRole('button', { name: labels.find(l => l !== right)!, exact: true }).click()
        await expect(page.getByText(`再看一次：${term} = ${right}`)).toBeVisible()
        await expect(page.locator('.option.right')).toHaveText(right)
        await page.getByRole('button', { name: '繼續' }).click()
      } else {
        await options.getByRole('button', { name: right, exact: true }).click()
        await expect(page.getByText('答對了！')).toBeVisible()
        await expect(options).toBeHidden()
      }
    } else {
      seen.written++
      const word = textOf((await page.locator('.zh-prompt').textContent())!.trim())
      const typed = plan.type?.[word] !== undefined && first(`type:${word}`) ? plan.type[word] : word.replace(' sb/sth', '')
      await input.fill(typed)
      await page.getByRole('button', { name: '檢查' }).click()
      const feedback = page.locator('.feedback')
      await expect(feedback).toBeVisible()
      if (await page.getByRole('button', { name: '繼續' }).isVisible()) await page.getByRole('button', { name: '繼續' }).click()
      // Right answers move on by themselves; either way the feedback clears for the next question.
      await expect(feedback).toHaveCount(0)
    }
  }
  throw new Error('Learn never finished')
}

test('daily seed: learn → read → done unlocks the 1st-textbook-unit reward only', async ({ page }) => {
  await importLesson(page)

  const seen = await learn(page, { type: { harvest: 'wrongword' } })
  // Every card is introduced and asked as multiple choice once; grammar is never typed,
  // and the missed word is typed again in a later round.
  expect(seen).toMatchObject({ intro: 4, choice: 4, written: 4 })
  expect(seen.rounds).toBeGreaterThan(1)
  await expect(page.getByText('全部 4 張都記住了！')).toBeVisible()

  await page.getByRole('button', { name: '開始閱讀' }).click()
  await page.getByRole('button', { name: /我讀完了/ }).click()
  await expect(page.getByText('今天的種子撒好了！')).toBeVisible()
  await expect(page.getByText('First textbook unit treat')).toBeVisible()
  await expect(page.getByText('First magazine treat')).toHaveCount(0)

  await page.getByRole('button', { name: '看我的獎勵' }).click()
  await page.getByRole('button', { name: '返回' }).click()
  // The word missed once went on the unit's hard pile.
  await expect(page.getByRole('button', { name: /有點難 1/ })).toBeVisible()
})

test('a multiple-choice miss shows the answer and is marked in the round summary', async ({ page }) => {
  await importLesson(page)
  await learn(page, { missChoice: ['seed'], stopAtSummary: true })

  await expect(page.getByText('第 1 輪完成 · 答對 3 / 4')).toBeVisible()
  await expect(page.locator('.list-row').filter({ hasText: 'seed' }).getByLabel('答錯')).toBeVisible()
  await expect(page.locator('.list-row').filter({ hasText: 'harvest' }).getByLabel('答對')).toBeVisible()
  // The missed card comes back first next round, still as multiple choice.
  await page.getByRole('button', { name: '下一輪' }).click()
  await expect(page.locator('.fc-front')).toHaveText('seed')
  await expect(page.getByRole('group', { name: '選項' })).toBeVisible()
})

test('typed answers: one typo is forgiven with the spelling shown; "其實我答對了" overrides', async ({ page }) => {
  await importLesson(page)
  await learn(page, { stopAtSummary: true })
  await page.getByRole('button', { name: '下一輪' }).click()

  // Round 2 types the words in card order: seed, harvest, take care of.
  const input = page.getByRole('textbox', { name: '輸入英文' })
  await expect(page.locator('.zh-prompt')).toHaveText('種子')
  await input.fill('sead')
  await page.getByRole('button', { name: '檢查' }).click()
  await expect(page.getByText('正確答案：seed')).toBeVisible()
  await page.getByRole('button', { name: '其實我答對了' }).click()

  await expect(page.locator('.zh-prompt')).toHaveText('收成')
  await input.fill('harvset')
  await page.getByRole('button', { name: '檢查' }).click()
  await expect(page.getByText('差一點！正確拼法是 harvest')).toBeVisible()
  await page.getByRole('button', { name: '繼續' }).click()

  // sb/sth is optional when typing a phrase.
  await expect(page.locator('.zh-prompt')).toHaveText('照顧')
  await input.fill('Take care of')
  await page.getByRole('button', { name: '檢查' }).click()
  await expect(page.getByText('答對了！take care of sb/sth')).toBeVisible()

  // That was the last open card, so Learn ends instead of showing another summary.
  await expect(page.getByText('全部 4 張都記住了！')).toBeVisible()
})
