import { handleAuthFailure } from '@/features/auth/authFailure'
import { toTask } from '@/features/tasks/api/client'
import { createRequest, type Fetch, type GetToken } from '@/lib/api'
import { apiGate } from '@/lib/apiGate'
import { getSessionToken } from '@/lib/sessionToken'
import type { WakeGate } from '@/lib/wakeGate'
import type { NowPick, NowRequest, NowResult, SuggestionAction } from '../model/types'

export { ApiError, isApiError } from '@/lib/api'

/** Shape of `POST /now`: the main pick is flat, and all null when nothing fits. */
interface NowResponseDto {
  readonly suggestionId: string | null
  readonly task: NowPick['task'] | null
  readonly why: string | null
  readonly alternates: readonly NowPick[]
}

const toPick = ({ task, why }: NowPick): NowPick => ({ task: toTask(task), why })

const toResult = ({ suggestionId, task, why, alternates }: NowResponseDto): NowResult => ({
  suggestionId,
  pick: task && why !== null ? toPick({ task, why }) : null,
  alternates: alternates.map(toPick),
})

/** Build the client around an injectable fetch (tests pass a mock). */
export const createNowApi = (
  fetchImpl: Fetch = (...args) => fetch(...args),
  base = '/api',
  getToken: GetToken = getSessionToken,
  gate?: WakeGate,
) => {
  const request = createRequest(fetchImpl, base, getToken, handleAuthFailure, gate)

  return {
    askNow: async (req: NowRequest): Promise<NowResult> => toResult(await request<NowResponseDto>('POST', '/now', req)),
    recordAction: async (suggestionId: string, action: SuggestionAction): Promise<void> => {
      await request<unknown>('POST', `/now/${suggestionId}/action`, { action })
    },
  }
}

export type NowApi = ReturnType<typeof createNowApi>

export const nowApi: NowApi = createNowApi(undefined, undefined, undefined, apiGate)
