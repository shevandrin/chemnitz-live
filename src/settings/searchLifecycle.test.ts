import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSettingsSearchLifecycle } from './searchLifecycle'

const automaticSettings = {
  nearbySearchMode: 'automatic' as const,
  nearbyRadiusMeters: 300,
}

afterEach(() => {
  vi.useRealTimers()
})

describe('settings search lifecycle', () => {
  it('searches immediately when the nearby search mode changes', () => {
    const search = vi.fn()
    const lifecycle = createSettingsSearchLifecycle({
      initialSettings: automaticSettings,
      isNearby: () => true,
      onSearch: search,
    })

    lifecycle.update({ nearbySearchMode: 'manual', nearbyRadiusMeters: 300 })

    expect(search).toHaveBeenCalledOnce()
  })

  it('debounces manual radius changes into one search', () => {
    vi.useFakeTimers()
    const search = vi.fn()
    const lifecycle = createSettingsSearchLifecycle({
      initialSettings: { nearbySearchMode: 'manual', nearbyRadiusMeters: 300 },
      isNearby: () => true,
      onSearch: search,
    })

    lifecycle.update({ nearbySearchMode: 'manual', nearbyRadiusMeters: 400 })
    lifecycle.update({ nearbySearchMode: 'manual', nearbyRadiusMeters: 500 })

    vi.advanceTimersByTime(399)
    expect(search).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(search).toHaveBeenCalledOnce()
  })

  it('ignores manual-radius changes while automatic mode is active', () => {
    vi.useFakeTimers()
    const search = vi.fn()
    const lifecycle = createSettingsSearchLifecycle({
      initialSettings: automaticSettings,
      isNearby: () => true,
      onSearch: search,
    })

    lifecycle.update({ nearbySearchMode: 'automatic', nearbyRadiusMeters: 1000 })
    vi.advanceTimersByTime(400)

    expect(search).not.toHaveBeenCalled()
  })

  it('cancels a pending radius search when the mode changes', () => {
    vi.useFakeTimers()
    const search = vi.fn()
    let nearby = true
    const lifecycle = createSettingsSearchLifecycle({
      initialSettings: { nearbySearchMode: 'manual', nearbyRadiusMeters: 300 },
      isNearby: () => nearby,
      onSearch: search,
    })

    lifecycle.update({ nearbySearchMode: 'manual', nearbyRadiusMeters: 600 })
    nearby = false
    lifecycle.cancel()
    vi.advanceTimersByTime(400)

    expect(search).not.toHaveBeenCalled()
  })

  it('does not search while Favorites mode is active', () => {
    const search = vi.fn()
    const lifecycle = createSettingsSearchLifecycle({
      initialSettings: automaticSettings,
      isNearby: () => false,
      onSearch: search,
    })

    lifecycle.update({ nearbySearchMode: 'manual', nearbyRadiusMeters: 300 })

    expect(search).not.toHaveBeenCalled()
  })

  it('applies reset mode and radius changes with one immediate search', () => {
    const search = vi.fn()
    const lifecycle = createSettingsSearchLifecycle({
      initialSettings: { nearbySearchMode: 'manual', nearbyRadiusMeters: 1000 },
      isNearby: () => true,
      onSearch: search,
    })

    lifecycle.update(automaticSettings)

    expect(search).toHaveBeenCalledOnce()
  })
})
