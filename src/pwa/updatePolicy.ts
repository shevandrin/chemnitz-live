export const PWA_UPDATE_CHECK_THROTTLE_MS = 60_000

export function shouldCheckForPwaUpdate(
  nowMs: number,
  lastCheckMs: number,
  throttleMs = PWA_UPDATE_CHECK_THROTTLE_MS,
): boolean {
  return Number.isFinite(nowMs) && Number.isFinite(lastCheckMs) && nowMs - lastCheckMs >= throttleMs
}
