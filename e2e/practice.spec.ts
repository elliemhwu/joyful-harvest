import { expect, test, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FIXTURE = fileURLToPath(new URL('./fixtures/lesson.json', import.meta.url))

async function importLesson(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '前往設定' }).click()
  await page.locator('input[type=file]').setInputFiles(FIXTURE)
  await page.getByRole('button', { name: '返回' }).click()
  await expect(page.getByText('Test Garden 測試花園')).toBeVisible()
}

test('home: the six practices, and no 今天的種子 / 澆水複習 / 單字抽考 / 綜合測驗', async ({ page }) => {
  await importLesson(page)
  for (const name of ['每日單字', '每日文法', '單字總複習', '文法總複習', '閱讀練習', '模擬小考']) {
    await expect(page.getByRole('button', { name: new RegExp(name) })).toBeVisible()
  }
  for (const name of ['今天的種子', '澆水複習', '單字抽考', '綜合測驗']) await expect(page.getByText(name)).toHaveCount(0)
})

test('每日單字: cards from every unit, then marked done for today', async ({ page }) => {
  await importLesson(page)
  await page.getByRole('button', { name: /每日單字/ }).click()
  await expect(page.locator('.fc-count')).toHaveText('1 / 3')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '✓ 知道了' }).click()
  await page.getByRole('button', { name: '完成' }).click()
  await expect(page.getByText('今天的 3 個單字背好了！')).toBeVisible()
  await page.getByRole('button', { name: '回首頁' }).click()
  await expect(page.getByRole('button', { name: /每日單字/ })).toContainText('今天做過了')
})

test('每日文法: drills with explanations and a score', async ({ page }) => {
  await importLesson(page)
  await page.getByRole('button', { name: /每日文法/ }).click()
  for (let i = 0; i < 2; i++) {
    // Always pick (A): right for one drill, wrong for the other.
    await page.locator('.option').first().click()
    await expect(page.locator('.explain')).toBeVisible()
    await page.locator('.btn.primary').last().click()
  }
  await expect(page.locator('.quiz-score')).toHaveText('1 / 2')
  await expect(page.getByText('再看一次這些文法')).toBeVisible()
  await page.getByRole('button', { name: '完成' }).click()
  await expect(page.getByText('今天的文法練習完成了！')).toBeVisible()
})

test('閱讀練習: answer first, then read, then the key words and grammar', async ({ page }) => {
  await importLesson(page)
  await page.getByRole('button', { name: /閱讀練習/ }).click()
  await page.getByRole('button', { name: /Test Garden/ }).click()
  await expect(page.getByText('We take care of every seed.')).toBeVisible()
  for (const q of await page.locator('.paper-q').all()) await q.locator('.option').first().click()
  await page.getByRole('button', { name: /交卷/ }).click()
  await expect(page.locator('.quiz-score')).toHaveText(/\d \/ 2/)
  await expect(page.getByText('第一句：We take care of every seed.')).toBeVisible()

  await page.getByRole('button', { name: '進入閱讀學習' }).first().click()
  await page.getByRole('button', { name: /我讀完了/ }).click()
  await expect(page.locator('.fc-count')).toHaveText('1 / 2')
  await page.getByRole('button', { name: '文法', exact: true }).click()
  await expect(page.getByRole('button', { name: '練習 2 題' })).toBeVisible()

  await page.getByRole('button', { name: '返回' }).click()
  await expect(page.getByRole('button', { name: /Test Garden/ })).toContainText('最佳')
})

test('模擬小考: untimed paper, hand in, scores by section', async ({ page }) => {
  await importLesson(page)
  await page.getByRole('button', { name: /模擬小考/ }).click()
  await page.getByRole('button', { name: '不計時' }).click()
  await page.getByRole('button', { name: /開始考試/ }).click()
  await expect(page.locator('.timer')).toHaveCount(0)
  await expect(page.getByText('文法選擇')).toBeVisible()
  await expect(page.getByText('閱讀測驗')).toBeVisible()

  page.on('dialog', d => d.accept())
  await page.getByRole('button', { name: /交卷（已作答 0/ }).click()
  await expect(page.locator('.quiz-score')).toHaveText(/^0 \/ \d+$/)
  await expect(page.locator('.score-table')).toContainText('文法選擇')
  await expect(page.getByText(/✗ 答案/).first()).toBeVisible()
})

test('模擬小考: timed paper shows the clock', async ({ page }) => {
  await importLesson(page)
  await page.getByRole('button', { name: /模擬小考/ }).click()
  await page.getByRole('button', { name: /開始考試/ }).click()
  await expect(page.locator('.timer')).toContainText(/19:5\d|20:00/)
})

test('挑戰 unit: listed with 直接挑戰, questions first, then back to the grammar she missed', async ({ page }) => {
  const lesson = JSON.parse(readFileSync(FIXTURE, 'utf8'))
  lesson.units[0].flow = 'challenge'
  const file = join(tmpdir(), 'challenge-lesson.json')
  writeFileSync(file, JSON.stringify(lesson))
  await page.goto('/')
  await page.getByRole('button', { name: '前往設定' }).click()
  await page.locator('input[type=file]').setInputFiles(file)
  await page.getByRole('button', { name: '返回' }).click()

  // Its card offers the challenge.
  await expect(page.getByText('挑戰', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /直接挑戰/ }).click()

  // 1 grammar drill + 2 reading questions. Leave them blank: all wrong.
  await expect(page.locator('.paper-q')).toHaveCount(3)
  page.on('dialog', d => d.accept())
  await page.getByRole('button', { name: /交卷/ }).click()
  await expect(page.locator('.quiz-score')).toHaveText('0 / 3')

  await page.getByRole('button', { name: '回頭學文法（1 個）' }).first().click()
  await expect(page.getByRole('button', { name: '練習 2 題' })).toBeVisible()
  // Skipping the last point's drills goes straight back to the marked paper.
  await page.getByRole('button', { name: '跳過練習 →' }).click()
  await expect(page.locator('.quiz-score')).toHaveText('0 / 3')

  await page.getByRole('button', { name: '回頭讀課文' }).first().click()
  await expect(page.getByRole('button', { name: /我讀完了/ })).toBeVisible()
  await page.getByRole('button', { name: '返回' }).click()
  await expect(page.getByRole('button', { name: /直接挑戰 · 最佳 0\/3/ })).toBeVisible()
})
