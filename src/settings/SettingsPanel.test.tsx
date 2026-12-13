import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'
import type { AppSettings } from '../domain/models'
import { SettingsPanel } from './SettingsPanel'

const settings: AppSettings = {
  nearbySearchMode: 'automatic',
  nearbyRadiusMeters: 300,
  departureHorizonMinutes: 30,
  platformGroupingEnabled: false,
}

function renderPanel(overrides: Partial<ComponentProps<typeof SettingsPanel>> = {}) {
  return renderToStaticMarkup(
    <SettingsPanel
      settings={settings}
      expanded={false}
      triggerRef={{ current: null }}
      onChange={vi.fn()}
      onReset={vi.fn()}
      onClose={vi.fn()}
      {...overrides}
    />,
  )
}

describe('SettingsPanel', () => {
  it('is collapsed by default', () => {
    expect(renderPanel()).toBe('')
  })

  it('renders automatic mode with its expansion explanation', () => {
    const markup = renderPanel({ expanded: true })

    expect(markup).toContain('Suchbereich für Haltestellen')
    expect(markup).toContain('Automatisch')
    expect(markup).toContain('Die Suche wird bei Bedarf automatisch')
    expect(markup).not.toContain('id="nearby-radius"')
    expect(markup).toContain('aria-labelledby="application-settings-heading"')
  })

  it('shows the radius control only in manual mode and preserves its value', () => {
    const manualSettings: AppSettings = {
      ...settings,
      nearbySearchMode: 'manual',
      nearbyRadiusMeters: 700,
    }
    const markup = renderPanel({ settings: manualSettings, expanded: true })

    expect(markup).toContain('id="nearby-radius"')
    expect(markup).toContain('value="700"')
    expect(markup).toContain('min="100"')
    expect(markup).toContain('max="1000"')
    expect(markup).toContain('step="100"')
  })

  it('renders the horizon control, reset action, and accessible labels', () => {
    const markup = renderPanel({ expanded: true })

    expect(markup).toContain('Abfahrtszeitraum')
    expect(markup).toContain('id="departure-horizon"')
    expect(markup).toContain('min="15"')
    expect(markup).toContain('max="60"')
    expect(markup).toContain('step="15"')
    expect(markup).toContain('Auf Standardwerte zurücksetzen')
    expect(markup).toContain('Die Verfügbarkeit hängt von den gelieferten Fahrplandaten ab.')
    expect(markup).toContain('Nach Steigen gruppieren')
    expect(markup).toContain('id="platform-grouping"')
    expect(markup).not.toContain('checked="checked"')
  })

  it('renders platform grouping enabled when it is selected', () => {
    const markup = renderPanel({
      settings: { ...settings, platformGroupingEnabled: true },
      expanded: true,
    })

    expect(markup).toContain('id="platform-grouping"')
    expect(markup).toContain('checked')
  })
})
