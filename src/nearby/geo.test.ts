import { describe, expect, it } from 'vitest'
import { boundsForDistance } from './geo'

describe('nearby bounding boxes', () => {
  it('converts a distance to latitude and longitude bounds', () => {
    const bounds = boundsForDistance(50.83, 12.92, 300)

    expect(bounds.minLat).toBeCloseTo(50.827305, 5)
    expect(bounds.maxLat).toBeCloseTo(50.832695, 5)
    expect(bounds.minLon).toBeCloseTo(12.9158, 3)
    expect(bounds.maxLon).toBeCloseTo(12.9242, 3)
  })

  it('uses a wider longitude span near the equator than near the poles', () => {
    const equator = boundsForDistance(0, 10, 1000)
    const highLatitude = boundsForDistance(80, 10, 1000)

    expect(equator.maxLon - equator.minLon).toBeLessThan(
      highLatitude.maxLon - highLatitude.minLon,
    )
  })

  it('clamps bounds at world edges', () => {
    const bounds = boundsForDistance(89.999, 179.999, 1000)

    expect(bounds.minLat).toBeGreaterThanOrEqual(-90)
    expect(bounds.maxLat).toBeLessThanOrEqual(90)
    expect(bounds.minLon).toBeGreaterThanOrEqual(-180)
    expect(bounds.maxLon).toBe(180)
  })

  it('rejects invalid coordinates and distances', () => {
    expect(() => boundsForDistance(91, 12, 300)).toThrow(RangeError)
    expect(() => boundsForDistance(50, 12, 0)).toThrow(RangeError)
  })
})
