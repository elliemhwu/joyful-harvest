import { expect, test, type Page } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const FIXTURE = fileURLToPath(new URL('./fixtures/quiz.json', import.meta.url))

async function importQuiz(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '前往設定' }).click()
  await page.locator('input[type=file]').setInputFiles(FIXTURE)
  await page.getByRole('button', { name: '返回' }).click()
  await expect(page.getByText('Quiz Garden', { exact: true })).toBeVisible()
}

// What the fixture's official words and phrases look like in each question.
const BY_ZH: Record<string, string> = {
  種子: 'seed', 收成: 'harvest', 偷: 'steal', 花園: 'garden', 澆水: 'water', 草莓: 'strawberry',
  照顧: 'take care of sb/sth', 放棄: 'give up', 尋找: 'in search of…', 期待: 'look forward to…', 出發: 'set off', 偶然遇到: 'run into', 看顧: 'look after', 擺脫: 'get rid of',
}
const BY_EN = Object.fromEntries(Object.entries(BY_ZH).map(([zh, en]) => [en, zh]))
const CLOZE: [string, string][] = [
  ['plant a', 'seed'], ['big this year', 'harvest'], ['my bike', 'stole'], ['full of flowers', 'garden'], ['the plants', 'water'], ['is sweet', 'strawberry'],
]
const FORMS: Record<string, string[]> = { steal: ['stole', 'stolen'], strawberry: ['strawberries'], give: ['gave', 'given'] }
const PHRASE_BY_SENTENCE: [string, string][] = [
  ['little brother', 'take care of sb/sth'], ['dream', 'give up'], ['food', 'in search of…'], ['trip', 'look forward to…'],
  ['early', 'set off'], ['my teacher', 'run into'], ['the dog', 'look after'], ['old sofa', 'get rid of'],
]
const PARAGRAPH = ['We plant a seed in spring.', 'Someone stole my bike.', 'She takes care of her little brother.',
  'The birds flew south in search of food.', 'The harvest was big this year.']
// The reading's 中文 for the sentences above; questions on other items use examples, which have none.
const ZH: [string, string][] = [['in spring', '我們在春天種下一顆種子。'], ['my bike', '有人偷了我的腳踏車。'],
  ['little brother', '她照顧她的弟弟。'], ['flew south', '鳥兒往南飛去尋找食物。'], ['big this year', '今年收成很好。']]
const MEANING: Record<string, string> = { steal: '偷', strawberry: '草莓', give: '放棄' }

const main = (page: Page) => page.locator('main')

async function expectTranslation(page: Page, sentence: string) {
  const zh = ZH.find(([s]) => sentence.includes(s))?.[1]
  if (zh) await expect(main(page).locator('.quiz-zh')).toHaveText(zh)
  else await expect(main(page).locator('.quiz-zh')).toHaveCount(0)
}

/** 片語填空's options have as many words as there are blanks. */
async function expectSameLength(page: Page) {
  const blanks = await main(page).locator('.blank').count()
  const words = (t: string) => t.replace(/ sb\/sth|…/g, '').trim().split(/\s+/).length
  for (const o of await main(page).locator('.option').allTextContents()) expect(words(o)).toBe(blanks)
}
const pick = (page: Page, text: string) => main(page).locator('.option', { hasText: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).click()

/** Answers the question on screen, right or (on purpose) wrong, and returns its kind. */
async function answer(page: Page, right = true) {
  const kind = (await main(page).locator('.kind').first().textContent())!
  const type = async (...values: string[]) => {
    const inputs = main(page).locator('input.quiz-input')
    for (let i = 0; i < values.length; i++) await inputs.nth(i).fill(right ? values[i] : 'nope')
    await page.getByRole('button', { name: '送出' }).click()
  }
  switch (kind) {
    case '看英文選中文': {
      const en = (await main(page).locator('.quiz-term').textContent())!
      if (right) await pick(page, BY_EN[en])
      else await main(page).locator('.option').filter({ hasNotText: BY_EN[en] }).first().click()
      break
    }
    case '看中文選英文': {
      const zh = (await main(page).locator('.quiz-term').textContent())!
      if (right) await pick(page, BY_ZH[zh])
      else await main(page).locator('.option').filter({ hasNotText: BY_ZH[zh] }).first().click()
      break
    }
    case '看中文拼英文': await type(BY_ZH[(await main(page).locator('.quiz-term').textContent())!].replace(' sb/sth', '')); break
    case '例句挖空': {
      // Four words to pick from, no hint.
      await expect(main(page).locator('.option')).toHaveCount(4)
      await expect(main(page).getByText(/提示/)).toHaveCount(0)
      const sentence = (await main(page).locator('.quiz-sentence').textContent())!
      await pick(page, CLOZE.find(([s]) => sentence.includes(s))![1])
      await expectTranslation(page, sentence)
      break
    }
    case '單字變化': {
      const forms = FORMS[(await main(page).locator('.quiz-term').textContent())!]
      // Past and past participle each get their own box.
      await expect(main(page).locator('input.quiz-input')).toHaveCount(forms.length)
      if (forms.length === 2) {
        await expect(main(page).getByRole('textbox', { name: '過去式' })).toBeVisible()
        await expect(main(page).getByRole('textbox', { name: '過去分詞' })).toBeVisible()
      }
      const base = (await main(page).locator('.quiz-term').textContent())!
      // Pick the meaning too, then 送出 checks it all.
      await pick(page, MEANING[base])
      await type(...forms)
      await expect(main(page).locator('.opt-gloss')).toHaveCount(4)
      break
    }
    case '片語填空': {
      const sentence = (await main(page).locator('.quiz-sentence').textContent())!
      const hit = PHRASE_BY_SENTENCE.find(([s]) => sentence.includes(s))![1]
      await expectSameLength(page)
      await pick(page, hit)
      await expectTranslation(page, sentence)
      break
    }
    case '段落排序':
      for (const s of PARAGRAPH) await main(page).getByRole('button', { name: s, exact: true }).click()
      await page.getByRole('button', { name: '對答案' }).click()
      // Right or wrong, every sentence's 中文 shows.
      await expect(main(page).locator('.order-answer .quiz-zh')).toHaveText(ZH.map(z => z[1]))
      break
    default: throw new Error(`unknown kind ${kind}`)
  }
  await expect(main(page).locator('.feedback')).toHaveText(right ? /^答對了！/ : /^正確答案：/)
  // Four-option questions show what every option means once answered.
  if (['看英文選中文', '看中文選英文', '例句挖空', '片語填空'].includes(kind)) await expect(main(page).locator('.option .opt-gloss')).toHaveCount(4)
  await page.getByRole('button', { name: '下一題' }).click()
  return kind
}

test('單字抽考: pick a range and a type, spell the words, retest the wrong one, add it to review', async ({ page }) => {
  await importQuiz(page)
  await page.getByRole('button', { name: /單字抽考/ }).click()

  // Names (France) and non-official words (shovel) aren't asked.
  await expect(page.getByRole('button', { name: '先勾選範圍' })).toBeDisabled()
  await page.getByRole('button', { name: '全選課文' }).click()
  await page.getByRole('radio', { name: '英選中' }).click()
  await expect(page.getByText('14 個')).toBeVisible()
  // Phrases aren't spelled: 拼寫 turns 片語 off.
  await page.getByRole('radio', { name: '拼寫' }).click()
  await expect(page.getByRole('checkbox', { name: '片語' })).toBeDisabled()
  await expect(page.getByRole('checkbox', { name: '片語' })).not.toBeChecked()
  await expect(page.getByText('6 個')).toBeVisible()
  await page.getByRole('radio', { name: '10 題' }).click()
  await page.getByRole('button', { name: '開始單字抽考（6 題）' }).click()

  await expect(main(page).getByText('第 1 / 6 題')).toBeVisible()
  // The hint shows the first and last letters and how long the word is.
  await expect(main(page).locator('.hint')).toHaveText(/^[a-z]_+[a-z]$/)
  expect(await answer(page, false)).toBe('看中文拼英文')
  for (let i = 0; i < 5; i++) await answer(page)

  await expect(page.locator('.quiz-score')).toHaveText('5 / 6')
  await expect(page.getByText('83 分')).toBeVisible()
  await expect(page.locator('.quiz-wrong')).toHaveCount(1)
  await expect(page.locator('.quiz-wrong')).toContainText('你的答案：nope')

  await page.getByRole('button', { name: '把錯的 1 個加入澆水複習' }).click()
  await expect(page.getByRole('button', { name: '已加入 1 張到澆水複習' })).toBeDisabled()
  const cards = await page.evaluate(async () => {
    const { db } = await import('/src/lib/db.ts')
    return db.cards.count()
  })
  expect(cards).toBe(1)

  await page.getByRole('button', { name: '重考錯的 1 題' }).click()
  await expect(main(page).getByText('第 1 / 1 題')).toBeVisible()
  await answer(page)
  await expect(page.locator('.quiz-score')).toHaveText('1 / 1')
  await expect(page.getByText('全對，太厲害了！')).toBeVisible()
})

test('綜合測驗: 單字變化, 例句挖空, 片語填空 and 段落排序 in sections, all answered right', async ({ page }) => {
  await importQuiz(page)
  await page.getByRole('button', { name: /綜合測驗/ }).click()
  await page.getByRole('button', { name: '全選課文' }).click()
  await page.getByRole('radio', { name: '15 題' }).click()
  await page.getByRole('button', { name: '開始綜合測驗（15 題）' }).click()

  // The range has 14 items and one paragraph, so it asks 15.
  await expect(main(page).getByText(/^第 1 \/ 15 題$/)).toBeVisible()
  const kinds: string[] = []
  for (let i = 0; i < 15; i++) kinds.push(await answer(page))
  // No plain word questions: those are for 單字抽考.
  expect([...new Set(kinds)]).toEqual(['單字變化', '例句挖空', '片語填空', '段落排序'])
  await expect(page.locator('.quiz-score')).toHaveText('15 / 15')
})
