import { expect, test } from '@playwright/test'

type Said = { text: string; rate: number; voice?: string }

// Fake installed voices and a recorder in place of the real voice.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const voices = [
      { name: 'Albert', lang: 'en-US', voiceURI: 'albert', localService: true, default: false },
      { name: 'Alex', lang: 'en-US', voiceURI: 'alex', localService: true, default: true },
      { name: 'Karen', lang: 'en-AU', voiceURI: 'karen', localService: true, default: false },
      { name: 'Thomas', lang: 'fr-FR', voiceURI: 'thomas', localService: true, default: false },
    ]
    const Base = window.SpeechSynthesisUtterance
    window.SpeechSynthesisUtterance = class extends Base {
      constructor(text?: string) {
        super(text)
        Object.defineProperty(this, 'voice', { writable: true, value: null })
      }
    }
    const said: Said[] = []
    ;(window as unknown as { said: Said[] }).said = said
    window.speechSynthesis.getVoices = () => voices as unknown as SpeechSynthesisVoice[]
    window.speechSynthesis.speak = u => {
      if (u.volume === 0) return
      said.push({ text: u.text, rate: Math.round(u.rate * 100) / 100, voice: (u.voice as { voiceURI?: string } | null)?.voiceURI })
    }
  })
})

const last = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as { said: Said[] }).said.at(-1))

test('設定 lists natural English voices (no novelty voices), previews both speeds, and remembers the choice', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '前往設定' }).click()
  const picker = page.getByRole('combobox', { name: '朗讀聲音' })
  await expect(picker.locator('option')).toHaveText(['自動（Alex）', 'Alex · en-US', 'Karen · en-AU'])

  await page.getByRole('button', { name: '試聽 0.6×' }).click()
  await expect.poll(() => last(page)).toMatchObject({ rate: 0.6, voice: 'alex' })

  await picker.selectOption('karen')
  await page.getByRole('button', { name: '試聽 1×' }).click()
  await expect.poll(() => last(page)).toMatchObject({ rate: 1, voice: 'karen' })

  // Still chosen after reopening the app.
  await page.reload()
  await page.getByRole('button', { name: '前往設定' }).click()
  await expect(page.getByRole('combobox', { name: '朗讀聲音' })).toHaveValue('karen')
  await page.getByRole('button', { name: '試聽 0.6×' }).click()
  await expect.poll(() => last(page)).toMatchObject({ rate: 0.6, voice: 'karen' })
})
