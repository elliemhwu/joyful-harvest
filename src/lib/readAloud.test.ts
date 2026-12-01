import { describe, expect, it } from 'vitest'
import { nearestSpeed, SPEEDS } from './readAloud'

describe('read-aloud speeds', () => {
  it('offers 0.6, 0.8 and 1', () => {
    expect(SPEEDS.map(s => s.rate)).toEqual([0.6, 0.8, 1])
  })
  it('moves a speed saved by an older version to the nearest one', () => {
    expect(nearestSpeed(0.5)).toBe(0.6)
    expect(nearestSpeed(0.85)).toBe(0.8)
    expect(nearestSpeed(0.95)).toBe(1)
    expect(nearestSpeed(1)).toBe(1)
  })
})
