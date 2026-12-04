import { isStaleData } from '../domain/time'
import { STALE_DATA_AFTER_MS } from '../refresh/policy'
import type { DepartureStationGroup } from './loader'

export function isDepartureGroupStale(
  group: DepartureStationGroup,
  referenceNowMs: number,
  staleAfterMs = STALE_DATA_AFTER_MS,
): boolean {
  return group.status === 'error' || isStaleData(
    group.lastSuccessfulAtMs,
    referenceNowMs,
    staleAfterMs,
  )
}
