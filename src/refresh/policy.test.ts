import { describe, expect, it } from 'vitest'
import { CvagApiError } from '../api/cvagClient'
import {
  DEPARTURE_POLL_INTERVAL_MS,
  getBackoffDelayMs,
  isTransientRefreshError,
  MAX_BACKOFF_MS,
  STALE_DATA_AFTER_MS,
} from './policy'

describe('refresh policy', () => {
  it('uses the documented polling and stale thresholds', () => {
    expect(DEPARTURE_POLL_INTERVAL_MS).toBe(30_000)
    expect(STALE_DATA_AFTER_MS).toBe(120_000)
  })

  it('caps client backoff but never caps an explicit Retry-After', () => {
    const rateLimit = new CvagApiError('http', 'rate limited', 429, 45_000)
    const longRetryAfter = new CvagApiError('http', 'rate limited', 429, 600_000)

    expect(getBackoffDelayMs(1, rateLimit)).toBe(45_000)
    expect(getBackoffDelayMs(1, longRetryAfter)).toBe(600_000)
    expect(getBackoffDelayMs(2, new TypeError('network'))).toBe(15_000)
    expect(getBackoffDelayMs(99, new Error('server'))).toBe(MAX_BACKOFF_MS)
  })

  it('does not retry permanent client errors', () => {
    const error = new CvagApiError('http', 'bad request', 400)

    expect(isTransientRefreshError(error)).toBe(false)
    expect(getBackoffDelayMs(1, error)).toBeNull()
  })
})
