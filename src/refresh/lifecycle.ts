export interface RefreshLifecycleOptions {
  pollIntervalMs: number
  countdownIntervalMs: number
  isVisible: () => boolean
  onPoll: () => void
  onCountdown: () => void
}

export interface RefreshLifecycle {
  start(): void
  stopPolling(): void
  handleVisibilityChange(): void
  schedulePoll(delayMs: number): void
  dispose(): void
}

export function createRefreshLifecycle(
  options: RefreshLifecycleOptions,
): RefreshLifecycle {
  let pollTimer: ReturnType<typeof setTimeout> | null = null
  let countdownTimer: ReturnType<typeof setInterval> | null = null

  const stopCountdown = () => {
    if (countdownTimer !== null) {
      clearInterval(countdownTimer)
      countdownTimer = null
    }
  }

  const stopPolling = () => {
    if (pollTimer !== null) {
      clearTimeout(pollTimer)
      pollTimer = null
    }
  }

  const startCountdown = () => {
    stopCountdown()
    if (options.isVisible()) {
      countdownTimer = setInterval(options.onCountdown, options.countdownIntervalMs)
    }
  }

  const schedulePoll = (delayMs: number) => {
    stopPolling()
    if (!options.isVisible()) {
      return
    }

    pollTimer = setTimeout(() => {
      pollTimer = null
      options.onPoll()
    }, delayMs)
  }

  return {
    start() {
      if (!options.isVisible()) {
        return
      }

      startCountdown()
      schedulePoll(options.pollIntervalMs)
    },
    stopPolling,
    handleVisibilityChange() {
      if (options.isVisible()) {
        startCountdown()
        schedulePoll(options.pollIntervalMs)
      } else {
        stopCountdown()
        stopPolling()
      }
    },
    schedulePoll,
    dispose() {
      stopCountdown()
      stopPolling()
    },
  }
}
