import { ApiError } from './api'

const MINUTE_MS = 60_000

/** An answer newer than this means "awake": safely under the 15 minutes before the free API sleeps. */
export const FRESH_MS = 10 * MINUTE_MS
/** How long one wake-up may take, the same limit as the hourly check. */
export const GIVE_UP_MS = 3 * MINUTE_MS
/** Wait between two pings. */
export const PAUSE_MS = 3_000

export type WakePhase = 'awake' | 'waking' | 'gave-up'

export interface WakeDeps {
  /** `true` only for `{"ping":"pong"}`; `false` or a rejection means "not yet". Must always settle. */
  readonly ping: () => Promise<boolean>
  readonly now: () => number
  readonly pause: (ms: number) => Promise<void>
}

export interface WakeGate {
  /** Resolves once the API is awake; rejects with `ApiError(0)` after `GIVE_UP_MS`. */
  readonly ensureAwake: () => Promise<void>
  /** Records that the API just answered something. */
  readonly noteAnswer: () => void
  readonly phase: () => WakePhase
  readonly subscribe: (onChange: () => void) => () => void
}

export const needsWake = (lastAnswerAt: number | null, now: number): boolean =>
  lastAnswerAt === null || now - lastAnswerAt > FRESH_MS

export const isPong = (body: unknown): boolean => (body as { readonly ping?: unknown } | null)?.ping === 'pong'

/** Build the gate around an injectable ping, clock and pause, so tests take no real time. */
export const createWakeGate = ({ ping, now, pause }: WakeDeps): WakeGate => {
  let lastAnswerAt: number | null = null
  let phase: WakePhase = 'awake'
  let running: Promise<void> | null = null
  let listeners: readonly (() => void)[] = []

  const setPhase = (next: WakePhase): void => {
    if (next === phase) return
    phase = next
    listeners.forEach((notify) => notify())
  }

  const noteAnswer = (): void => {
    lastAnswerAt = now()
  }

  const wake = async (): Promise<void> => {
    const startedAt = now()
    while (now() - startedAt < GIVE_UP_MS) {
      if (await ping().catch(() => false)) {
        noteAnswer()
        setPhase('awake')
        return
      }
      await pause(PAUSE_MS)
    }
    setPhase('gave-up')
    throw new ApiError(0, 'The server didn’t wake up. Nothing was sent.')
  }

  return {
    ensureAwake: async () => {
      if (!needsWake(lastAnswerAt, now())) return
      if (!running) {
        running = wake().finally(() => {
          running = null
        })
        setPhase('waking')
      }
      await running
    },
    noteAnswer,
    phase: () => phase,
    subscribe: (onChange) => {
      const listener = () => onChange()
      listeners = [...listeners, listener]
      return () => {
        listeners = listeners.filter((l) => l !== listener)
      }
    },
  }
}
