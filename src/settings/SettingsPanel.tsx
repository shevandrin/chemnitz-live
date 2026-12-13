import { useEffect, useRef } from 'react'
import type { AppSettings, NearbySearchMode } from '../domain/models'

interface FocusTriggerRef {
  current: HTMLButtonElement | null
}

interface SettingsPanelProps {
  settings: AppSettings
  expanded: boolean
  triggerRef: FocusTriggerRef
  onChange: (settings: AppSettings) => void
  onReset: () => void
  onClose: () => void
}

const PANEL_ID = 'application-settings-panel'
const HEADING_ID = 'application-settings-heading'

export function SettingsPanel({
  settings,
  expanded,
  triggerRef,
  onChange,
  onReset,
  onClose,
}: SettingsPanelProps) {
  const firstControlRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!expanded) {
      return
    }

    firstControlRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return
      }

      event.preventDefault()
      onClose()
      window.setTimeout(() => triggerRef.current?.focus(), 0)
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [expanded, onClose, triggerRef])

  if (!expanded) {
    return null
  }

  const changeSearchMode = (nearbySearchMode: NearbySearchMode) => {
    onChange({ ...settings, nearbySearchMode })
  }

  return (
    <section
      id={PANEL_ID}
      className="settings-panel"
      aria-labelledby={HEADING_ID}
    >
      <div className="settings-panel-header">
        <h2 id={HEADING_ID}>Einstellungen</h2>
        <button
          className="settings-close-button"
          type="button"
          onClick={onClose}
        >
          Schließen
        </button>
      </div>

      <fieldset className="settings-fieldset">
        <legend>Suchbereich für Haltestellen</legend>
        <div className="settings-mode-options">
          <label>
            <input
              ref={firstControlRef}
              type="radio"
              name="nearby-search-mode"
              value="automatic"
              checked={settings.nearbySearchMode === 'automatic'}
              onChange={() => changeSearchMode('automatic')}
            />
            Automatisch
          </label>
          <label>
            <input
              type="radio"
              name="nearby-search-mode"
              value="manual"
              checked={settings.nearbySearchMode === 'manual'}
              onChange={() => changeSearchMode('manual')}
            />
            Manuell
          </label>
        </div>
        {settings.nearbySearchMode === 'automatic' && (
          <p className="settings-help">
            Die Suche wird bei Bedarf automatisch von 300 auf 500 und 1000 Meter erweitert.
          </p>
        )}
      </fieldset>

      {settings.nearbySearchMode === 'manual' && (
        <div className="settings-control">
          <label htmlFor="nearby-radius">Suchradius</label>
          <output htmlFor="nearby-radius">{settings.nearbyRadiusMeters} m</output>
          <input
            id="nearby-radius"
            type="range"
            min="100"
            max="1000"
            step="100"
            value={settings.nearbyRadiusMeters}
            onChange={(event) => onChange({
              ...settings,
              nearbyRadiusMeters: Number(event.target.value),
            })}
          />
        </div>
      )}

      <div className="settings-control">
        <label htmlFor="departure-horizon">Abfahrtszeitraum</label>
        <output htmlFor="departure-horizon">{settings.departureHorizonMinutes} Minuten</output>
        <input
          id="departure-horizon"
          type="range"
          min="15"
          max="60"
          step="15"
          value={settings.departureHorizonMinutes}
          onChange={(event) => onChange({
            ...settings,
            departureHorizonMinutes: Number(event.target.value) as AppSettings['departureHorizonMinutes'],
          })}
        />
        <p className="settings-help">
          Die Verfügbarkeit hängt von den gelieferten Fahrplandaten ab.
        </p>
      </div>

      <div className="settings-control settings-checkbox-control">
        <label htmlFor="platform-grouping">
          <input
            id="platform-grouping"
            type="checkbox"
            checked={settings.platformGroupingEnabled}
            onChange={(event) => onChange({
              ...settings,
              platformGroupingEnabled: event.target.checked,
            })}
          />
          Nach Steigen gruppieren
        </label>
        <p className="settings-help">
          Wenn Bahnsteigdaten verfügbar sind, werden Abfahrten nach Steig gruppiert.
        </p>
      </div>

      <button className="settings-reset-button" type="button" onClick={onReset}>
        Auf Standardwerte zurücksetzen
      </button>
    </section>
  )
}
