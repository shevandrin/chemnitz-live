export const PWA_ACTIVATION_TIMEOUT_MS = 15_000

export type PwaUpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'dismissed'
  | 'activating'
  | 'reload-pending'
  | 'failed'

export interface PwaUpdateSnapshot {
  state: PwaUpdateState
  waitingWorker: ServiceWorker | null
  error: string | null
}

export interface PwaUpdateLifecycleOptions {
  activationTimeoutMs?: number
  onReload?: () => void
  onStateChange?: (snapshot: PwaUpdateSnapshot) => void
}

export interface PwaUpdateLifecycle {
  attachRegistration(registration: ServiceWorkerRegistration | undefined): void
  check(update: () => Promise<void>): Promise<boolean>
  dismiss(): void
  handleNeedRefresh(): void
  handleNeedReload(): void
  reopen(): void
  activate(updateServiceWorker: () => Promise<void>): Promise<boolean>
  fail(message?: string): void
  getSnapshot(): PwaUpdateSnapshot
  dispose(): void
}

type TimerHandle = ReturnType<typeof setTimeout>

const DEFAULT_FAILURE_MESSAGE = 'Update konnte nicht angewendet werden'

export function createPwaUpdateLifecycle(
  options: PwaUpdateLifecycleOptions = {},
): PwaUpdateLifecycle {
  const activationTimeoutMs = options.activationTimeoutMs ?? PWA_ACTIVATION_TIMEOUT_MS
  let registration: ServiceWorkerRegistration | undefined
  let state: PwaUpdateState = 'idle'
  let waitingWorker: ServiceWorker | null = null
  let dismissedWorker: ServiceWorker | null = null
  let error: string | null = null
  let checkInFlight = false
  let activationInFlight = false
  let activationTimer: TimerHandle | undefined
  let reloadRequested = false
  let disposed = false
  let refreshPending = false
  const workerListeners = new Map<ServiceWorker, () => void>()
  let registrationListener: (() => void) | undefined

  const getSnapshot = (): PwaUpdateSnapshot => ({ state, waitingWorker, error })

  const notify = () => {
    if (disposed) {
      return
    }
    options.onStateChange?.(getSnapshot())
  }

  const setState = (nextState: PwaUpdateState, nextError: string | null = null) => {
    state = nextState
    error = nextError
    notify()
  }

  const clearActivationTimer = () => {
    if (activationTimer !== undefined) {
      clearTimeout(activationTimer)
      activationTimer = undefined
    }
  }

  const handleWorkerState = (worker: ServiceWorker) => {
    if (worker.state !== 'redundant' || worker !== waitingWorker || reloadRequested) {
      return
    }

    activationInFlight = false
    clearActivationTimer()
    setState('failed', DEFAULT_FAILURE_MESSAGE)
  }

  const observeWorker = (worker: ServiceWorker) => {
    if (workerListeners.has(worker)) {
      return
    }

    const listener = () => handleWorkerState(worker)
    worker.addEventListener('statechange', listener)
    workerListeners.set(worker, listener)
  }

  const stopObservingWorkers = () => {
    for (const [worker, listener] of workerListeners) {
      worker.removeEventListener('statechange', listener)
    }
    workerListeners.clear()
  }

  const handleActivationTimeout = () => {
    activationTimer = undefined
    if (!activationInFlight || reloadRequested) {
      return
    }

    activationInFlight = false
    setState('failed', 'Update konnte nicht rechtzeitig angewendet werden')
  }

  const attachRegistration = (nextRegistration: ServiceWorkerRegistration | undefined) => {
    if (disposed) {
      return
    }

    if (registration === nextRegistration) {
      return
    }

    registrationListener?.()
    stopObservingWorkers()
    registration = nextRegistration
    registrationListener = undefined

    if (registration === undefined) {
      return
    }

    const updateFoundListener = () => {
      const installingWorker = registration?.installing
      if (installingWorker !== undefined && installingWorker !== null) {
        observeWorker(installingWorker)
      }
    }

    const attachedRegistration = registration
    attachedRegistration.addEventListener('updatefound', updateFoundListener)
    registrationListener = () => attachedRegistration.removeEventListener('updatefound', updateFoundListener)
    const currentWorker = registration.installing ?? registration.waiting
    if (currentWorker !== null && currentWorker !== undefined) {
      observeWorker(currentWorker)
    }
    if (registration.waiting !== null && refreshPending) {
      handleNeedRefresh()
    }
  }

  const check = async (update: () => Promise<void>): Promise<boolean> => {
    if (disposed || checkInFlight || activationInFlight || state === 'reload-pending') {
      return false
    }

    checkInFlight = true
    const previousState = state === 'available' || state === 'dismissed' ? state : 'idle'
    setState('checking')

    try {
      await update()
      if (state === 'checking') {
        setState(previousState)
      }
      return true
    } catch {
      if (state === 'checking') {
        setState('failed', 'Update konnte nicht geprüft werden')
      }
      return false
    } finally {
      checkInFlight = false
    }
  }

  const handleNeedRefresh = () => {
    if (disposed || activationInFlight || reloadRequested) {
      return
    }

    if (registration === undefined) {
      refreshPending = true
      return
    }

    refreshPending = false
    const nextWorker = registration?.waiting ?? null
    if (nextWorker === null) {
      setState('failed', DEFAULT_FAILURE_MESSAGE)
      return
    }

    observeWorker(nextWorker)
    if (
      nextWorker === waitingWorker &&
      (state === 'available' || state === 'dismissed' || state === 'failed')
    ) {
      return
    }

    if (nextWorker === dismissedWorker) {
      waitingWorker = nextWorker
      setState('dismissed')
      return
    }

    dismissedWorker = null
    waitingWorker = nextWorker
    setState('available')
  }

  const dismiss = () => {
    if (!disposed && waitingWorker !== null && (state === 'available' || state === 'failed')) {
      dismissedWorker = waitingWorker
      setState('dismissed')
    }
  }

  const reopen = () => {
    if (!disposed && waitingWorker !== null && (state === 'dismissed' || state === 'failed')) {
      setState('available')
    }
  }

  const activate = async (updateServiceWorker: () => Promise<void>): Promise<boolean> => {
    if (
      disposed ||
      activationInFlight ||
      reloadRequested ||
      waitingWorker === null ||
      (state !== 'available' && state !== 'dismissed' && state !== 'failed')
    ) {
      return false
    }

    if (registration?.waiting !== waitingWorker) {
      waitingWorker = registration?.waiting ?? null
      setState('failed', DEFAULT_FAILURE_MESSAGE)
      return false
    }

    activationInFlight = true
    clearActivationTimer()
    setState('activating')
    activationTimer = setTimeout(handleActivationTimeout, activationTimeoutMs)

    try {
      await updateServiceWorker()
      return true
    } catch {
      activationInFlight = false
      clearActivationTimer()
      setState('failed', DEFAULT_FAILURE_MESSAGE)
      return false
    }
  }

  const handleNeedReload = () => {
    if (disposed || reloadRequested || state !== 'activating') {
      return
    }

    reloadRequested = true
    activationInFlight = false
    clearActivationTimer()
    setState('reload-pending')
    options.onReload?.()
  }

  const fail = (message = DEFAULT_FAILURE_MESSAGE) => {
    if (disposed) {
      return
    }

    activationInFlight = false
    clearActivationTimer()
    setState('failed', message)
  }

  const dispose = () => {
    disposed = true
    clearActivationTimer()
    registrationListener?.()
    registrationListener = undefined
    stopObservingWorkers()
    registration = undefined
  }

  return {
    attachRegistration,
    check,
    dismiss,
    handleNeedRefresh,
    handleNeedReload,
    reopen,
    activate,
    fail,
    getSnapshot,
    dispose,
  }
}
