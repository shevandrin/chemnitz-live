import type { Departure } from '../domain/models'
import { sortDeparturesChronologically } from '../domain/time'

export interface PlatformDepartureGroup {
  platform: string | null
  departures: Departure[]
}

export type PlatformGroupingResult =
  | {
      grouped: false
      groups: [PlatformDepartureGroup]
    }
  | {
      grouped: true
      groups: PlatformDepartureGroup[]
    }

function normalizePlatform(platform: string | null): string | null {
  if (platform === null) {
    return null
  }

  const normalized = platform.trim()
  return normalized.length > 0 ? normalized : null
}

const platformCollator = new Intl.Collator('en', {
  numeric: true,
  sensitivity: 'base',
})

function comparePlatforms(first: string, second: string): number {
  return platformCollator.compare(first, second)
}

export function groupDeparturesByPlatform(
  departures: readonly Departure[],
): PlatformGroupingResult {
  const normalizedDepartures = departures.map((departure) => ({
    departure,
    platform: normalizePlatform(departure.platform),
  }))
  const hasKnownPlatform = normalizedDepartures.some(
    ({ platform }) => platform !== null,
  )

  if (!hasKnownPlatform) {
    return {
      grouped: false,
      groups: [
        {
          platform: null,
          departures: sortDeparturesChronologically(
            normalizedDepartures.map(({ departure }) => departure),
          ),
        },
      ],
    }
  }

  const groups = new Map<string, PlatformDepartureGroup>()

  for (const { departure, platform } of normalizedDepartures) {
    const key = platform ?? ''
    const group = groups.get(key)

    if (group) {
      group.departures.push(departure)
      continue
    }

    groups.set(key, {
      platform,
      departures: [departure],
    })
  }

  const knownGroups = [...groups.values()]
    .filter((group): group is PlatformDepartureGroup & { platform: string } => {
      return group.platform !== null
    })
    .sort((first, second) => comparePlatforms(first.platform, second.platform))
  const unknownGroup = groups.get('')

  return {
    grouped: true,
    groups: [
      ...knownGroups,
      ...(unknownGroup ? [unknownGroup] : []),
    ].map((group) => ({
      ...group,
      departures: sortDeparturesChronologically(group.departures),
    })),
  }
}
