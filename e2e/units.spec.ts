import { expect, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}.json`, import.meta.url))

test('我的單元: edit, archive and restore several units, then delete them', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '前往設定' }).click()
  await page.locator('input[type=file]').setInputFiles(fixture('lesson'))
  await page.locator('input[type=file]').setInputFiles(fixture('quiz'))
  const main = page.locator('main')

  // Archive both: the home screen has nothing to study, but the units stay in 設定.
  await main.getByRole('button', { name: '編輯' }).click()
  await main.getByLabel('全選').check()
  await main.getByRole('button', { name: '封存（2）' }).click()
  await expect(main.getByText('已封存：Quiz Garden、Test Garden')).toBeVisible()
  await main.getByRole('button', { name: '完成' }).click()
  await expect(main.locator('.tag', { hasText: '已封存' })).toHaveCount(2)

  await page.getByRole('button', { name: '返回' }).click()
  await expect(main.getByText('Test Garden')).toHaveCount(0)
  await expect(main.getByText('單元都封存了', { exact: false })).toBeVisible()

  // Bring one back.
  await page.getByRole('button', { name: '前往設定' }).click()
  await main.getByRole('button', { name: '編輯' }).click()
  await main.getByRole('checkbox', { name: /Quiz Garden/ }).check()
  await main.getByRole('button', { name: '取消封存（1）' }).click()
  await main.getByRole('button', { name: '完成' }).click()
  await page.getByRole('button', { name: '返回' }).click()
  await page.getByRole('button', { name: '課程', exact: true }).click()
  await expect(main.getByText('Quiz Garden', { exact: true })).toBeVisible()
  await expect(main.getByText('Test Garden', { exact: true })).toHaveCount(0)

  // Delete both, after confirming.
  await page.getByRole('button', { name: '設定' }).click()
  await main.getByRole('button', { name: '編輯' }).click()
  await expect(main.getByRole('button', { name: /刪除/ })).toBeDisabled()
  await main.getByLabel('全選').check()
  page.once('dialog', d => d.accept())
  await main.getByRole('button', { name: '刪除（2）' }).click()
  await expect(main.getByText('我的單元')).toHaveCount(0)
})
