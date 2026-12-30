import type { Fetch } from './api'
import { createWakeGate, isPong } from './wakeGate'

const PING_TIMEOUT_MS = 30_000

/** Ask the public `/ping` route whether the API is up. Sends no credentials. */
export const createPing =
  (fetchImpl: Fetch, base = '/api') =>
  async (): Promise<boolean> => {
    const response = await fetchImpl(`${base}/ping`, {
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(PING_TIMEOUT_MS),
    })
    return isPong(await response.json())
  }

/** The one gate the whole app shares. */
export const apiGate = createWakeGate({
  ping: createPing((...args) => fetch(...args)),
  now: () => Date.now(),
  pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
})
