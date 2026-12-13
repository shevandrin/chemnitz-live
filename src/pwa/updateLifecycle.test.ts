import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createPwaUpdateLifecycle,
  PWA_ACTIVATION_TIMEOUT_MS,
} from './updateLifecycle'

function createWorker() {
  const listeners = new Set<() => void>()
  let state: ServiceWorkerState = 'installed'
  const worker = {
    get state() {
      return state
    },
    addEventListener(_type: string, listener: EventListener) {
      listeners.add(listener as unknown as () => void)
    },
    removeEventListener(_type: string, listener: EventListener) {
      listeners.delete(listener as unknown as () => void)
    },
    setState(nextState: ServiceWorkerState) {
      state = nextState
      for (const listener of listeners) {
        listener()
      }
    },
  } as unknown as ServiceWorker & { setState: (nextState: ServiceWorkerState) => void }

  return worker
}

function createRegistration(waitingWorker: ServiceWorker | null) {
  const listeners = new Set<() => void>()
  let currentWaitingWorker = waitingWorker
  return {
    get waiting() {
      return currentWaitingWorker
    },
    installing: null,
    active: null,
    addEventListener(_type: string, listener: EventListener) {
      listeners.add(listener as unknown as () => void)
    },
    removeEventListener(_type: string, listener: EventListener) {
      listeners.delete(listener as unknown as () => void)
    },
    emitUpdateFound() {
      for (const listener of listeners) {
        listener()
      }
    },
    setWaiting(nextWorker: ServiceWorker | null) {
      currentWaitingWorker = nextWorker
    },
  } as unknown as ServiceWorkerRegistration & {
    emitUpdateFound: () => void
    setWaiting: (nextWorker: ServiceWorker | null) => void
  }
}

describe('PWA update lifecycle', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('deduplicates repeated waiting events and supports reopening a dismissed update', () => {
    const worker = createWorker()
    const registration = createRegistration(worker)
    const lifecycle = createPwaUpdateLifecycle()
    lifecycle.attachRegistration(registration)

    lifecycle.handleNeedRefresh()
    expect(lifecycle.getSnapshot().state).toBe('available')
    lifecycle.dismiss()
    expect(lifecycle.getSnapshot().state).toBe('dismissed')

    lifecycle.handleNeedRefresh()
    expect(lifecycle.getSnapshot().state).toBe('dismissed')
    lifecycle.reopen()
    expect(lifecycle.getSnapshot().state).toBe('available')
  })

  it('queues an early waiting callback until registration is available', () => {
    const worker = createWorker()
    const registration = createRegistration(worker)
    const lifecycle = createPwaUpdateLifecycle()

    lifecycle.handleNeedRefresh()
    expect(lifecycle.getSnapshot().state).toBe('idle')
    lifecycle.attachRegistration(registration)

    expect(lifecycle.getSnapshot().state).toBe('available')
  })

  it('announces a newer worker after the previous one was dismissed', () => {
    const firstWorker = createWorker()
    const secondWorker = createWorker()
    const registration = createRegistration(firstWorker)
    const lifecycle = createPwaUpdateLifecycle()
    lifecycle.attachRegistration(registration)

    lifecycle.handleNeedRefresh()
    lifecycle.dismiss()
    registration.setWaiting(secondWorker)
    lifecycle.handleNeedRefresh()

    expect(lifecycle.getSnapshot().state).toBe('available')
    expect(lifecycle.getSnapshot().waitingWorker).toBe(secondWorker)
  })

  it('prevents overlapping checks and restores an available state after checking', async () => {
    let resolveUpdate: (() => void) | undefined
    const update = vi.fn(() => new Promise<void>((resolve) => {
      resolveUpdate = resolve
    }))
    const lifecycle = createPwaUpdateLifecycle()
    const firstCheck = lifecycle.check(update)
    const secondCheck = lifecycle.check(update)

    expect(await secondCheck).toBe(false)
    expect(update).toHaveBeenCalledTimes(1)
    resolveUpdate?.()
    expect(await firstCheck).toBe(true)
    expect(lifecycle.getSnapshot().state).toBe('idle')
  })

  it('reports update-check failures without throwing and remains recoverable', async () => {
    const lifecycle = createPwaUpdateLifecycle()

    expect(await lifecycle.check(async () => {
      throw new Error('network unavailable')
    })).toBe(false)
    expect(lifecycle.getSnapshot().state).toBe('failed')
    expect(lifecycle.getSnapshot().error).toBe('Update konnte nicht geprüft werden')
  })

  it('allows only one activation request and one reload after duplicate callbacks', async () => {
    const worker = createWorker()
    const registration = createRegistration(worker)
    const reload = vi.fn()
    const lifecycle = createPwaUpdateLifecycle({ onReload: reload })
    lifecycle.attachRegistration(registration)
    lifecycle.handleNeedRefresh()

    const update = vi.fn(async () => undefined)
    expect(await lifecycle.activate(update)).toBe(true)
    expect(await lifecycle.activate(update)).toBe(false)
    expect(update).toHaveBeenCalledTimes(1)

    lifecycle.handleNeedReload()
    lifecycle.handleNeedReload()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('reports activation request failures and permits a retry', async () => {
    const worker = createWorker()
    const registration = createRegistration(worker)
    const lifecycle = createPwaUpdateLifecycle()
    lifecycle.attachRegistration(registration)
    lifecycle.handleNeedRefresh()

    const update = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('activation failed'))
      .mockResolvedValueOnce(undefined)

    expect(await lifecycle.activate(update)).toBe(false)
    expect(lifecycle.getSnapshot().state).toBe('failed')
    expect(await lifecycle.activate(update)).toBe(true)
    expect(update).toHaveBeenCalledTimes(2)
  })

  it('recovers after activation timeout and permits retry', async () => {
    vi.useFakeTimers()
    const worker = createWorker()
    const registration = createRegistration(worker)
    const lifecycle = createPwaUpdateLifecycle({ activationTimeoutMs: PWA_ACTIVATION_TIMEOUT_MS })
    lifecycle.attachRegistration(registration)
    lifecycle.handleNeedRefresh()

    const update = vi.fn(async () => undefined)
    expect(await lifecycle.activate(update)).toBe(true)
    vi.advanceTimersByTime(PWA_ACTIVATION_TIMEOUT_MS)
    expect(lifecycle.getSnapshot().state).toBe('failed')
    expect(lifecycle.getSnapshot().error).toContain('rechtzeitig')
    expect(await lifecycle.activate(update)).toBe(true)
  })

  it('recovers when the waiting worker becomes redundant', () => {
    const worker = createWorker()
    const registration = createRegistration(worker)
    const lifecycle = createPwaUpdateLifecycle()
    lifecycle.attachRegistration(registration)
    lifecycle.handleNeedRefresh()
    worker.setState('redundant')

    expect(lifecycle.getSnapshot().state).toBe('failed')
  })

  it('cleans up registration listeners and activation timers', async () => {
    vi.useFakeTimers()
    const worker = createWorker()
    const registration = createRegistration(worker)
    const lifecycle = createPwaUpdateLifecycle()
    lifecycle.attachRegistration(registration)
    lifecycle.handleNeedRefresh()
    await lifecycle.activate(async () => undefined)
    lifecycle.dispose()
    vi.advanceTimersByTime(PWA_ACTIVATION_TIMEOUT_MS)

    expect(lifecycle.getSnapshot().state).toBe('activating')
  })
})
