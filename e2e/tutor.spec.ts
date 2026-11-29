import { expect, test, type Page } from '@playwright/test'

const unit = (id: string, title: string, category?: 'textbook' | 'magazine') =>
  ({ id, version: 1, title, category, items: [], grammar: [], paragraphs: [] })

/** Serves a published library without touching public/packs (which is local-only and git-ignored). */
async function stubLibrary(page: Page) {
  const units = [unit('unit-1', 'Lesson One'), unit('mag-1', 'Magazine One', 'magazine')]
  const rewards = {
    version: 2,
    rewards: [
      // An old-style goal naming one unit, as published before goals counted units.
      { id: 'r-old', title: 'Old unit reward', icon: 'cake', kind: 'tutor', goal: { type: 'unitComplete', unitId: 'unit-4' } },
      { id: 'r-mag', title: 'Magazine reward', icon: 'star', kind: 'tutor', goal: { type: 'unitsComplete', category: 'magazine', count: 1 } },
    ],
  }
  await page.route('**/packs/index.json*', r => r.fulfill({ json: {
    units: units.map(u => ({ id: u.id, version: 1, url: `packs/${u.id}.json`, title: u.title })),
    rewards: { version: 2, url: 'config/rewards.json' },
  } }))
  for (const u of units) await page.route(`**/packs/${u.id}.json*`, r => r.fulfill({ json: u }))
  await page.route('**/config/rewards.json*', r => r.fulfill({ json: rewards }))
}

// Read-only: never publishes, so nothing on disk changes.
test('tutor: units show a category badge; reward goals count units by type', async ({ page }) => {
  await stubLibrary(page)
  await page.goto('/#tutor')
  await expect(page.getByRole('heading', { name: 'Units' })).toBeVisible()

  // The generic icon after each checkbox is now a 課文 / 課外閱讀 badge.
  await expect(page.locator('.row-card', { hasText: 'Lesson One' }).getByRole('img', { name: '課文' })).toHaveClass(/cat-textbook/)
  await expect(page.locator('.row-card', { hasText: 'Magazine One' }).getByRole('img', { name: '課外閱讀' })).toHaveClass(/cat-magazine/)

  await page.getByRole('button', { name: 'Rewards' }).click()
  // "unit-4 finished" is read as the 1st textbook unit.
  await expect(page.getByText('→ 完成第 1 個課文單元')).toBeVisible()
  await expect(page.getByText('→ 完成 1 篇課外閱讀')).toBeVisible()
  await expect(page.locator('option', { hasText: 'Unit finished' })).toHaveCount(0)

  const first = page.locator('.reward-edit').first()
  const type = first.getByRole('combobox', { name: 'Unit type' })
  await expect(type.locator('option')).toHaveText(['課文', '課外閱讀'])
  await first.getByRole('spinbutton', { name: 'Goal amount' }).fill('2')
  await expect(first.getByText('→ 完成第 2 個課文單元')).toBeVisible()
  await type.selectOption('magazine')
  await expect(first.getByText('→ 完成 2 篇課外閱讀')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publish' })).toBeEnabled()
})
