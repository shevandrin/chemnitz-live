import { describe, expect, it } from 'vitest'
import { shouldCheckForPwaUpdate } from './updatePolicy'

describe('PWA update checks', () => {
  it('allows the initial check and throttles repeated foreground checks', () => {
    expect(shouldCheckForPwaUpdate(60_000, 0)).toBe(true)
    expect(shouldCheckForPwaUpdate(60_001, 60_000)).toBe(false)
    expect(shouldCheckForPwaUpdate(120_000, 60_000)).toBe(true)
  })

  it('rejects invalid timestamps', () => {
    expect(shouldCheckForPwaUpdate(Number.NaN, 0)).toBe(false)
    expect(shouldCheckForPwaUpdate(1_000, Number.NaN)).toBe(false)
  })
})
