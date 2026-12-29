import { expect, test, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FIXTURE = fileURLToPath(new URL('./fixtures/lesson.json', import.meta.url))

/** 課程 → the lesson's page. */
async function openUnit(page: Page, title = 'Test Garden') {
  await page.getByRole('button', { name: '課程', exact: true }).click()
  await page.getByRole('button', { name: new RegExp(title) }).click()
}
async function importLesson(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '前往設定' }).click()
  await page.locator('input[type=file]').setInputFiles(FIXTURE)
  await page.getByRole('button', { name: '返回' }).click()
  await expect(page.getByRole('button', { name: '課程', exact: true })).toBeVisible()
}

test('home: 每天, 課程 and 測驗; a unit is one line that opens its own page, and back returns to the list', async ({ page }) => {
  await importLesson(page)
  const button = (name: string | RegExp) => page.getByRole('button', { name })
  await expect(button(/每日單字/)).toBeVisible()
  await expect(button(/每日文法/)).toBeVisible()
  await expect(button(/模擬小考|Test Garden/)).toHaveCount(0)

  await page.getByRole('button', { name: '測驗', exact: true }).click()
  for (const name of [/單字總複習/, /文法總複習/, /模擬小考/]) await expect(button(name)).toBeVisible()

  await openUnit(page)
  await button('Paragraph 1').click()
  await button('返回').click()
  await expect(button('Paragraph 1')).toBeVisible()
  await button('返回').click()
  await expect(page.getByRole('button', { name: '課程', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(button(/Test Garden/)).toBeVisible()
})

test('每日單字: cards from every unit, then marked done for today', async ({ page }) => {
  await importLesson(page)
  await page.getByRole('button', { name: /每日單字/ }).click()
  await expect(page.locator('.fc-count')).toHaveText('1 / 3')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '✓ 知道了' }).click()
  await page.getByRole('button', { name: '完成' }).click()
  await expect(page.getByText('完成了今天的 3 個單字！')).toBeVisible()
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
  await expect(page.getByText('完成了今天的文法練習！')).toBeVisible()
})

test('閱讀練習: answer first, then read, then the key words and grammar', async ({ page }) => {
  await importLesson(page)
  await openUnit(page)
  await page.getByRole('button', { name: /整篇閱讀測驗/ }).click()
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
  await expect(page.getByRole('button', { name: /整篇閱讀測驗/ })).toContainText('最佳')
})

test('模擬小考: untimed paper, hand in, scores by section', async ({ page }) => {
  await importLesson(page)
  await page.getByRole('button', { name: '測驗', exact: true }).click()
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
  await page.getByRole('button', { name: '測驗', exact: true }).click()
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
  await page.getByRole('button', { name: '課程', exact: true }).click()
  await expect(page.getByText('挑戰', { exact: true })).toBeVisible()
  await openUnit(page)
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

/** The fixture as a magazine article whose paragraph has three check questions. */
async function importMagazine(page: Page) {
  const lesson = JSON.parse(readFileSync(FIXTURE, 'utf8'))
  lesson.units[0].category = 'magazine'
  lesson.units[0].paragraphs[0].questions = [1, 2, 3].map(i => ({ id: `q${i}`, type: 'choice', prompt: `Q${i}?`, options: ['yes', 'no'], answer: 0 }))
  const file = join(tmpdir(), 'magazine-lesson.json')
  writeFileSync(file, JSON.stringify(lesson))
  await page.goto('/')
  await page.getByRole('button', { name: '前往設定' }).click()
  await page.locator('input[type=file]').setInputFiles(file)
  await page.getByRole('button', { name: '返回' }).click()
}
async function answerCheck(page: Page, option: string, count = 3) {
  for (let i = 0; i < count; i++) {
    await page.getByRole('button', { name: option, exact: true }).click()
    await page.locator('.btn.primary').last().click()
  }
}

test('課外閱讀: read, test, then the words; afterwards read and be tested again, then the whole article', async ({ page }) => {
  await importMagazine(page)
  await openUnit(page)
  await page.getByRole('button', { name: 'Paragraph 1' }).click()
  await expect(page.locator('.steps .step')).toHaveText(['閱讀', '檢測', '單字', '文法'])
  await page.getByRole('button', { name: /我讀完了/ }).click()
  await answerCheck(page, 'no')
  await expect(page.locator('.fc-count')).toHaveText('1 / 3')
  await page.getByRole('button', { name: '跳過單字卡 →' }).click()
  await page.getByRole('button', { name: '跳過練習 →' }).click()
  await expect(page.getByText('答對 0 / 3')).toBeVisible()
  await page.locator('.overlay').click({ position: { x: 5, y: 5 } })

  await page.getByRole('button', { name: '再閱讀和檢測一次' }).click()
  await page.getByRole('button', { name: /我讀完了/ }).click()
  await answerCheck(page, 'yes')
  await expect(page.getByText('答對 0 / 3 → 3 / 3')).toBeVisible()

  await page.getByRole('button', { name: '整篇閱讀測驗' }).click()
  await expect(page.locator('.paper-q')).toHaveCount(2)
  page.on('dialog', d => d.accept())
  await page.getByRole('button', { name: '返回' }).click()
  await page.getByRole('button', { name: /整篇閱讀測驗/ }).click()
  await page.getByRole('button', { name: /交卷/ }).click()
  await page.getByRole('button', { name: '返回' }).click()
  await expect(page.getByRole('button', { name: /整篇閱讀測驗 · 最佳 0\/2/ })).toBeVisible()
})

test('閱讀: the word card floats in the player\'s place, switches words, and closes on a tap elsewhere', async ({ page }) => {
  await importLesson(page)
  await openUnit(page)
  await page.getByRole('button', { name: 'Paragraph 1' }).click()
  await page.getByRole('button', { name: '閱讀', exact: true }).click()
  const card = page.getByRole('dialog', { name: '單字說明' })
  const player = page.getByRole('group', { name: '聽整段' })
  await expect(player).toBeVisible()

  await page.locator('.reading').getByRole('button', { name: 'seed' }).click()
  await expect(card).toContainText('種子')
  await expect(card).toBeInViewport({ ratio: 1 })
  await expect(player).toHaveCount(0)
  await card.getByRole('button', { name: '看整句中文' }).click()
  await expect(card).toBeVisible()

  await page.locator('.reading').getByRole('button', { name: 'harvest' }).click()
  await expect(card).toContainText('收成')
  await page.getByText('先自己試著讀讀看').click()
  await expect(card).toHaveCount(0)
  await expect(player).toBeVisible()
})

test('閱讀: a word inside a phrase offers the phrase too, and the card never covers the tapped word', async ({ page }) => {
  const lesson = JSON.parse(readFileSync(FIXTURE, 'utf8'))
  const unit = lesson.units[0]
  const [s] = unit.paragraphs[0].sentences
  const word = s.marks.find((m: { ref: string }) => m.ref.startsWith('w-'))
  const phrase = s.text.slice(Math.max(0, s.text.indexOf(word.text) - 4), s.text.indexOf(word.text) + word.text.length)
  unit.items.push({ id: 'p-extra', kind: 'phrase', text: 'extra phrase', zh: '測試片語', level: 3 })
  s.marks.push({ text: phrase, ref: 'p-extra' })
  // Long enough that the tapped word sits at the bottom of the screen.
  const pad = Array.from({ length: 12 }, (_, i) => ({ id: `pad${i}`, text: 'We walked slowly along the quiet road and talked about the old days.', zh: '我們走著。', marks: [] }))
  unit.paragraphs[0].sentences = [...pad, ...unit.paragraphs[0].sentences]
  const file = join(tmpdir(), 'phrase-lesson.json')
  writeFileSync(file, JSON.stringify(lesson))
  await page.goto('/')
  await page.getByRole('button', { name: '前往設定' }).click()
  await page.locator('input[type=file]').setInputFiles(file)
  await page.getByRole('button', { name: '返回' }).click()
  await openUnit(page)
  await page.getByRole('button', { name: 'Paragraph 1' }).click()
  await page.getByRole('button', { name: '閱讀', exact: true }).click()

  const target = page.locator('.reading').getByRole('button', { name: word.text, exact: true }).first()
  await target.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().bottom - window.innerHeight + 5))
  await target.evaluate(el => (el as HTMLElement).click())
  const card = page.getByRole('dialog', { name: '單字說明' })
  await expect(card).toBeVisible()
  await expect.poll(async () => {
    const [t, c] = [await target.boundingBox(), await card.boundingBox()]
    return t!.y + t!.height <= c!.y
  }).toBe(true)
  await card.getByRole('button', { name: 'extra phrase' }).click()
  await expect(card).toContainText('測試片語')
})

test('鼓勵: minutes are counted while she studies, not while the phone lies there', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 22, 19, 0) })
  await importLesson(page)
  await page.getByRole('button', { name: /每日單字/ }).click()
  await expect(page.locator('.fc-count')).toHaveText('1 / 3')
  for (let i = 0; i < 11; i++) {
    await page.evaluate(() => window.dispatchEvent(new Event('scroll')))
    await page.clock.runFor(60_000)
  }
  await page.clock.runFor(30 * 60_000) // left lying: only the first two minutes can count
  for (let i = 0; i < 3; i++) { await page.getByRole('button', { name: '✓ 知道了' }).click(); await page.clock.runFor(1000) }
  await page.getByRole('button', { name: '完成' }).click()
  await expect(page.getByText(/你今天學習了 1[123] 分鐘，做得很好！/)).toBeVisible()
  await expect(page.getByText('流淚撒種的，必歡呼收割。')).toBeVisible()
})

test('每日快讀: a new paragraph read cold, studied, then read twice more, with speeds and questions', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 22, 19, 0) })
  await importMagazine(page)
  await page.getByRole('button', { name: /每日快讀/ }).click()
  const read = async (seconds: number) => {
    await page.getByRole('button', { name: '開始' }).click()
    await expect(page.locator('.reading')).toContainText('We take care of every seed.')
    await expect(page.locator('.reading [role=button]')).toHaveCount(0)
    await page.clock.runFor(seconds * 1000)
    await page.getByRole('button', { name: '讀完了' }).click()
  }
  await read(12)
  await answerCheck(page, 'yes', 2)
  // Study mode: words can be tapped, and the cards are one tap away.
  await expect(page.getByText('慢慢學這一段')).toBeVisible()
  await page.locator('.reading [role=button]').first().click()
  await expect(page.getByRole('dialog', { name: '單字說明' })).toBeVisible()
  await page.getByRole('button', { name: '關閉' }).click()
  await page.getByRole('button', { name: '單字', exact: true }).click()
  await expect(page.locator('.fc-count')).toBeVisible()
  await page.getByRole('button', { name: '課文', exact: true }).click()
  await page.getByRole('button', { name: '學完了' }).click()
  await expect(page.locator('.speed-line')).toHaveCount(1)
  await read(10)
  await read(8)
  await answerCheck(page, 'yes', 1)
  await expect(page.getByText(/你變快了！每分鐘多讀 \d+ 個字！/)).toBeVisible()
  await expect(page.getByText('答對 3 / 3')).toBeVisible()
  await expect(page.locator('.speed-line')).toHaveCount(3)
  await page.getByRole('button', { name: '回首頁' }).click()
  await expect(page.getByRole('button', { name: /每日快讀/ })).toContainText('今天做過了')

  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(page.getByText('最多 5 句 · 90 個字')).toBeVisible()
  await page.getByLabel('快讀長度').fill('1')
  await expect(page.getByText('最多 4 句 · 60 個字')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await expect(page.getByLabel('快讀長度')).toHaveValue('1')
})

test('每日快讀: nothing to read links to the length setting', async ({ page }) => {
  await importLesson(page)
  await page.getByRole('button', { name: /每日快讀/ }).click()
  await page.getByRole('button', { name: '調整快讀長度' }).click()
  await expect(page.getByLabel('快讀長度')).toBeVisible()
})
