import { expect, test, type Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const FIXTURE = fileURLToPath(new URL('./fixtures/lesson.json', import.meta.url))

// Card order in the fixture: seed, harvest, take care of sb/sth, will + V.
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

const front = (page: Page) => page.locator('.fc-face.front .fc-body')
const count = (page: Page) => page.locator('.fc-count')
async function expectPiles(page: Page, learning: number, know: number) {
  await expect(page.locator('.fc-piles .pile.learning')).toHaveText(String(learning))
  await expect(page.locator('.fc-piles .pile.know')).toHaveText(String(know))
}

/** Drags the card like a finger swipe. */
async function swipe(page: Page, dir: 'right' | 'left') {
  const box = (await page.locator('.fc-drag').boundingBox())!
  const y = box.y + box.height / 2
  const x = box.x + box.width / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + (dir === 'right' ? 160 : -160), y, { steps: 8 })
  await expect(page.locator('.fc-drag')).toHaveAttribute('data-dir', dir === 'right' ? 'know' : 'learning')
  await page.mouse.up()
}

test('a paragraph: flip, swipe, undo, repeat 還在學習 until known, then read and earn the reward', async ({ page }) => {
  await importLesson(page)
  await openUnit(page)
  await page.getByRole('button', { name: 'Paragraph 1' }).click()

  // English on the front; a tap flips to the meaning. Grammar has its own step, so 3 cards.
  await expect(count(page)).toHaveText('1 / 3')
  await expect(front(page)).toContainText('seed')
  await page.locator('.fc-drag').click()
  await expect(page.locator('.fc-inner')).toHaveClass(/flipped/)
  await expect(page.locator('.fc-face.back')).toContainText('種子')

  // Swipe right = 知道了, left = 還在學習.
  await swipe(page, 'right')
  await expect(count(page)).toHaveText('2 / 3')
  await expect(page.locator('.fc-inner')).not.toHaveClass(/flipped/)
  await swipe(page, 'left')
  await expectPiles(page, 1, 1)

  // Undo brings harvest back and takes it off the orange pile.
  await page.getByRole('button', { name: '復原上一張' }).click()
  await expect(front(page)).toContainText('harvest')
  await expectPiles(page, 0, 1)

  // Buttons do the same as swiping.
  await page.getByRole('button', { name: '✕ 還在學習' }).click()
  await page.getByRole('button', { name: '✓ 知道了' }).click()

  await expect(page.getByText('這一輪完成了')).toBeVisible()
  await page.getByRole('button', { name: '繼續複習 1 張' }).click()
  await expect(count(page)).toHaveText('1 / 1')
  await expect(front(page)).toContainText('harvest')
  await page.getByRole('button', { name: '✓ 知道了' }).click()

  await expect(page.getByText('全部 3 張都知道了！')).toBeVisible()

  // 文法: the explanation, then its drills with the answer explained.
  await page.getByRole('button', { name: '接著學文法' }).click()
  await expect(page.getByText('will + V').first()).toBeVisible()
  await page.getByRole('button', { name: '練習 2 題' }).click()
  await page.getByRole('button', { name: /will$/ }).click()
  await expect(page.getByText('未來式：will + 原形動詞。')).toBeVisible()
  await page.getByRole('button', { name: '下一題' }).click()
  await page.getByRole('button', { name: /grows$/ }).click()
  await expect(page.getByText('will 後面接原形動詞。')).toBeVisible()
  await page.getByRole('button', { name: /看結果|完成|下一題/ }).first().click()
  await page.getByRole('button', { name: '開始閱讀' }).click()
  await page.getByRole('button', { name: /我讀完了/ }).click()
  await expect(page.getByText('你好棒！完成了這一課的學習！')).toBeVisible()
  await expect(page.getByText('First textbook unit treat')).toBeVisible()
  await expect(page.getByText('First magazine treat')).toHaveCount(0)

  await page.getByRole('button', { name: '看我的獎勵' }).click()
  await page.getByRole('button', { name: '返回' }).click()
  await openUnit(page)
  // harvest was missed once, so it is on the unit's 生難字 pile.
  await expect(page.getByRole('button', { name: /生難字 1/ })).toBeVisible()
})

test('☆ puts a card on 生難字, and 生難字 review uses the same flashcards', async ({ page }) => {
  await importLesson(page)
  await openUnit(page)
  await page.getByRole('button', { name: 'Paragraph 1' }).click()
  const star = page.getByRole('button', { name: '生難字（加星號）' }).first()
  await star.click()
  await expect(star).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: '返回' }).click()
  await page.getByRole('button', { name: /生難字 1/ }).click()
  await page.getByRole('button', { name: /開始複習（1 張）/ }).click()
  await expect(count(page)).toHaveText('1 / 1')
  await expect(front(page)).toContainText('seed')
  await expect(page.getByRole('button', { name: '生難字（加星號）' }).first()).toHaveAttribute('aria-pressed', 'true')
})

test('settings: 中文 on the front', async ({ page }) => {
  await importLesson(page)
  await openUnit(page)
  await page.getByRole('button', { name: 'Paragraph 1' }).click()
  await page.getByRole('button', { name: '單字卡設定' }).click()
  await page.getByRole('radio', { name: '中文' }).click()
  await expect(front(page)).toContainText('種子')
  await page.locator('.fc-drag').click()
  await expect(page.locator('.fc-face.back')).toContainText('seed')
})

test('auto-play flips each card and moves on without sorting it', async ({ page }) => {
  await importLesson(page)
  await openUnit(page)
  await page.getByRole('button', { name: 'Paragraph 1' }).click()
  await page.getByRole('button', { name: '自動播放' }).click()
  await expect(page.locator('.fc-inner')).toHaveClass(/flipped/, { timeout: 4000 })
  await expect(count(page)).toHaveText('2 / 3', { timeout: 4000 })
  await expectPiles(page, 0, 0)
  await page.getByRole('button', { name: '停止自動播放' }).click()
  await expect(page.getByRole('button', { name: '自動播放' })).toBeVisible()
})

test('考試重點 review uses the same flashcards', async ({ page }) => {
  await importLesson(page)
  await openUnit(page)
  await page.getByRole('button', { name: /考試重點 2/ }).click()
  await page.getByRole('button', { name: /開始複習（2 張）/ }).click()
  await expect(count(page)).toHaveText('1 / 2')
  await page.getByRole('button', { name: '✓ 知道了' }).click()
  await page.getByRole('button', { name: '✓ 知道了' }).click()
  await expect(page.getByText('全部 2 張都知道了！')).toBeVisible()
})

test('reads just the term aloud: on each new card, and from 🔊', async ({ page }) => {
  // Record what would be spoken instead of using the machine's voices.
  await page.addInitScript(() => {
    const said: { text: string; volume: number }[] = []
    ;(window as unknown as { said: typeof said }).said = said
    window.speechSynthesis.speak = u => { said.push({ text: u.text, volume: u.volume }) }
  })
  const spoken = () => page.evaluate(() =>
    (window as unknown as { said: { text: string; volume: number }[] }).said.filter(s => s.volume !== 0).map(s => s.text))

  await importLesson(page)
  await openUnit(page)
  await page.getByRole('button', { name: 'Paragraph 1' }).click()
  // The first tap unlocks speech with a silent utterance (needed on iPhone).
  expect(await page.evaluate(() => (window as unknown as { said: { volume: number }[] }).said.some(s => s.volume === 0))).toBe(true)

  await expect.poll(spoken).toEqual(['seed'])
  await page.getByRole('button', { name: '聽發音' }).first().click()
  await expect.poll(spoken).toEqual(['seed', 'seed'])

  await page.getByRole('button', { name: '✓ 知道了' }).click()
  await page.getByRole('button', { name: '✓ 知道了' }).click()
  // "take care of sb/sth" is read as words, not slashes.
  await expect.poll(spoken).toEqual(['seed', 'seed', 'harvest', 'take care of something'])
})

test('單字 and 文法 can be skipped: any step in any order', async ({ page }) => {
  await importLesson(page)
  await openUnit(page)
  await page.getByRole('button', { name: 'Paragraph 1' }).click()
  await page.getByRole('button', { name: '跳過單字卡 →' }).click()
  await expect(page.getByRole('button', { name: '練習 2 題' })).toBeVisible()
  await page.getByRole('button', { name: '閱讀', exact: true }).click()
  await expect(page.getByRole('button', { name: /我讀完了/ })).toBeVisible()

  // The step tabs switch between cards, grammar and reading.
  await page.getByRole('button', { name: '單字', exact: true }).click()
  await expect(count(page)).toHaveText('1 / 3')
  await page.getByRole('button', { name: '閱讀', exact: true }).click()
  await page.getByRole('button', { name: /我讀完了/ }).click()
  await expect(page.getByText('你好棒！完成了這一課的學習！')).toBeVisible()
})
