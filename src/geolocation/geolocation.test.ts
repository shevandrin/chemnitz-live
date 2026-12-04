import { describe, expect, it, vi } from 'vitest'
import {
  createGeolocationAdapter,
  GeolocationAdapterError,
} from './geolocation'

function position(latitude = 50.83, longitude = 12.92): GeolocationPosition {
  return {
    coords: {
      latitude,
      longitude,
      accuracy: 10,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
      toJSON: () => ({}),
    },
    timestamp: Date.now(),
    toJSON: () => ({}),
  }
}

function error(code: number): GeolocationPositionError {
  return { code, message: 'mock error' } as GeolocationPositionError
}

describe('geolocation adapter', () => {
  it('resolves the current coordinates without tracking', async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success(position())
    })
    const adapter = createGeolocationAdapter({ getCurrentPosition })

    await expect(adapter.getCurrentPosition()).resolves.toEqual({
      latitude: 50.83,
      longitude: 12.92,
    })
    expect(getCurrentPosition).toHaveBeenCalledOnce()
  })

  it.each([
    [1, 'denied'],
    [2, 'unavailable'],
    [3, 'timeout'],
  ] as const)('maps browser error %s', async (code, kind) => {
    const adapter = createGeolocationAdapter({
      getCurrentPosition: (_success, failure) => failure?.(error(code)),
    })

    await expect(adapter.getCurrentPosition()).rejects.toMatchObject({ kind })
  })

  it('reports unsupported browsers', async () => {
    const adapter = createGeolocationAdapter(undefined)

    await expect(adapter.getCurrentPosition()).rejects.toEqual(
      expect.objectContaining<Partial<GeolocationAdapterError>>({
        kind: 'unsupported',
      }),
    )
  })
})
