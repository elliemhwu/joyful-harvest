import { describe, expect, it } from 'vitest'
import { voiceRank } from './speech'

const v = (name: string, lang = 'en-US', isDefault = false) => ({ name, lang, default: isDefault })

describe('voiceRank', () => {
  it('prefers Samantha, then the default voice, then other natural voices, US first', () => {
    const ranked = [v('Daniel', 'en-GB'), v('Karen', 'en-AU'), v('Samantha'), v('Nicky', 'en-US', true), v('Aaron')]
      .sort((a, b) => voiceRank(a) - voiceRank(b)).map(x => x.name)
    expect(ranked).toEqual(['Samantha', 'Nicky', 'Aaron', 'Daniel', 'Karen'])
  })
  it('puts character voices last, even with an accent in the name', () => {
    expect(voiceRank(v('Grandma (English (United States))'))).toBeGreaterThan(voiceRank(v('Moira', 'en-IE')))
  })
})
