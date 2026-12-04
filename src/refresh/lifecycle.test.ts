import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRefreshLifecycle } from './lifecycle'

afterEach(() => {
  vi.useRealTimers()
})

describe('refresh lifecycle', () => {
  it('polls after 30 seconds and counts down every second', () => {
    vi.useFakeTimers()
    const visible = true
    const poll = vi.fn()
    const countdown = vi.fn()
    const lifecycle = createRefreshLifecycle({
      pollIntervalMs: 30_000,
      countdownIntervalMs: 1_000,
      isVisible: () => visible,
      onPoll: poll,
      onCountdown: countdown,
    })

    lifecycle.start()
    vi.advanceTimersByTime(2_999)
    expect(countdown).toHaveBeenCalledTimes(2)
    expect(poll).not.toHaveBeenCalled()
    vi.advanceTimersByTime(27_001)
    expect(poll).toHaveBeenCalledOnce()
  })

  it('suspends timers while hidden and refreshes on visibility return', () => {
    vi.useFakeTimers()
    let visible = true
    const poll = vi.fn()
    const countdown = vi.fn()
    const lifecycle = createRefreshLifecycle({
      pollIntervalMs: 30_000,
      countdownIntervalMs: 1_000,
      isVisible: () => visible,
      onPoll: poll,
      onCountdown: countdown,
    })

    lifecycle.start()
    visible = false
    lifecycle.handleVisibilityChange()
    vi.advanceTimersByTime(60_000)
    expect(poll).not.toHaveBeenCalled()
    expect(countdown).not.toHaveBeenCalled()

    visible = true
    lifecycle.handleVisibilityChange()
    vi.advanceTimersByTime(1_000)
    expect(countdown).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(29_000)
    expect(poll).toHaveBeenCalledOnce()
  })

  it('replaces an existing poll timer and cleans up resources', () => {
    vi.useFakeTimers()
    const poll = vi.fn()
    const lifecycle = createRefreshLifecycle({
      pollIntervalMs: 30_000,
      countdownIntervalMs: 1_000,
      isVisible: () => true,
      onPoll: poll,
      onCountdown: vi.fn(),
    })

    lifecycle.start()
    lifecycle.schedulePoll(5_000)
    vi.advanceTimersByTime(5_000)
    expect(poll).toHaveBeenCalledOnce()
    lifecycle.dispose()
    vi.advanceTimersByTime(60_000)
    expect(poll).toHaveBeenCalledOnce()
  })
})
