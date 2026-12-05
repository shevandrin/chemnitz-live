import type { NearbySearchMode } from '../domain/models'

export interface SearchSettingsSnapshot {
  nearbySearchMode: NearbySearchMode
  nearbyRadiusMeters: number
}

export interface SettingsSearchLifecycle {
  update(settings: SearchSettingsSnapshot): void
  cancel(): void
  dispose(): void
}

interface SettingsSearchLifecycleOptions {
  initialSettings: SearchSettingsSnapshot
  isNearby: () => boolean
  onSearch: () => void
  debounceMs?: number
}

export function createSettingsSearchLifecycle({
  initialSettings,
  isNearby,
  onSearch,
  debounceMs = 400,
}: SettingsSearchLifecycleOptions): SettingsSearchLifecycle {
  let previousSettings = { ...initialSettings }
  let pendingTimer: ReturnType<typeof setTimeout> | null = null

  const cancel = () => {
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer)
      pendingTimer = null
    }
  }

  return {
    update(settings) {
      const searchModeChanged =
        previousSettings.nearbySearchMode !== settings.nearbySearchMode
      const radiusChanged =
        previousSettings.nearbyRadiusMeters !== settings.nearbyRadiusMeters
      previousSettings = { ...settings }

      if (!searchModeChanged && !radiusChanged) {
        return
      }

      cancel()

      if (!isNearby()) {
        return
      }

      if (searchModeChanged) {
        onSearch()
        return
      }

      if (settings.nearbySearchMode === 'manual' && radiusChanged) {
        pendingTimer = setTimeout(() => {
          pendingTimer = null
          if (isNearby()) {
            onSearch()
          }
        }, debounceMs)
      }
    },
    cancel,
    dispose: cancel,
  }
}
