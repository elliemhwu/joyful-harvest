import { describe, expect, it } from 'vitest'
import { nearestSpeed, SPEEDS } from './readAloud'

describe('read-aloud speeds', () => {
  it('offers 0.7, 0.85 and 1', () => {
    expect(SPEEDS.map(s => s.rate)).toEqual([0.7, 0.85, 1])
  })
  it('moves a speed saved by an older version to the nearest one', () => {
    expect(nearestSpeed(0.6)).toBe(0.7)
    expect(nearestSpeed(0.75)).toBe(0.7)
    expect(nearestSpeed(0.9)).toBe(0.85)
    expect(nearestSpeed(1)).toBe(1)
  })
})
