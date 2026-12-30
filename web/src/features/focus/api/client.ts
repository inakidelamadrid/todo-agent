import { handleAuthFailure } from '@/features/auth/authFailure'
import { createRequest, type Fetch, type GetToken } from '@/lib/api'
import { apiGate } from '@/lib/apiGate'
import { getSessionToken } from '@/lib/sessionToken'
import type { WakeGate } from '@/lib/wakeGate'

/** Mirrors `FocusOutcome` in `api/app/focus/schemas.py`. */
export type FocusOutcome = 'done' | 'more-time' | 'stuck' | 'abandoned'

/** Build the client around an injectable fetch (tests pass a mock). */
export const createFocusApi = (
  fetchImpl: Fetch = (...args) => fetch(...args),
  base = '/api',
  getToken: GetToken = getSessionToken,
  gate?: WakeGate,
) => {
  const request = createRequest(fetchImpl, base, getToken, handleAuthFailure, gate)

  return {
    startSession: async (taskId: string, plannedMinutes: number): Promise<string> =>
      (await request<{ readonly id: string }>('POST', '/focus-sessions', { taskId, plannedMinutes })).id,
    endSession: async (id: string, outcome: FocusOutcome): Promise<void> => {
      await request<unknown>('PATCH', `/focus-sessions/${id}`, { outcome })
    },
  }
}

export const focusApi = createFocusApi(undefined, undefined, undefined, apiGate)
