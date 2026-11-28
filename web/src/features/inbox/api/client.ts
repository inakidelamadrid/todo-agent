import { handleAuthFailure } from '@/features/auth/authFailure'
import { createRequest, type Fetch, type GetToken } from '@/lib/api'
import { getSessionToken } from '@/lib/sessionToken'
import type { Energy, TaskContext, TaskSize } from '@/features/tasks/model/types'
import type { Confidence, DateKey, InboxItem, ItemType } from '../model/types'

export { ApiError, isApiError } from '@/lib/api'

/** Flat shape the API returns: every type's fields, null where they don't apply. */
interface InboxItemDto {
  readonly id: string
  readonly dumpId: string
  readonly type: ItemType
  readonly status: string
  readonly summary: string
  readonly confidence: Confidence
  readonly size: TaskSize | null
  readonly energy: Energy | null
  readonly context: TaskContext | null
  readonly firstStep: string | null
  readonly body: string | null
  readonly amountCents: number | null
  readonly currency: string | null
  readonly doDate: DateKey | null
  readonly dueDate: DateKey | null
  readonly snoozedUntil: DateKey | null
  readonly createdAt: string
}

/** Pure: narrow the flat DTO to its variant; drops `status` and `snoozedUntil` (the list only holds visible items). */
export const toInboxItem = (dto: InboxItemDto): InboxItem => {
  const base = { id: dto.id, dumpId: dto.dumpId, summary: dto.summary, confidence: dto.confidence, createdAt: dto.createdAt }
  switch (dto.type) {
    case 'task':
      return {
        ...base,
        type: 'task',
        size: dto.size ?? 'S',
        energy: dto.energy ?? 'medium',
        context: dto.context ?? 'anywhere',
        doDate: dto.doDate,
        dueDate: dto.dueDate,
        firstStep: dto.firstStep ?? '',
      }
    case 'reminder':
      return { ...base, type: 'reminder', doDate: dto.doDate }
    case 'note':
      return { ...base, type: 'note', body: dto.body ?? '' }
    case 'expense':
      return { ...base, type: 'expense', amountCents: dto.amountCents ?? 0, currency: dto.currency ?? 'MXN' }
    default: {
      const unknown: never = dto.type
      throw new Error(`Unknown inbox item type: ${String(unknown)}`)
    }
  }
}

/** Build the client around an injectable fetch (tests pass a mock). */
export const createInboxApi = (
  fetchImpl: Fetch = (...args) => fetch(...args),
  base = '/api',
  getToken: GetToken = getSessionToken,
) => {
  const request = createRequest(fetchImpl, base, getToken, handleAuthFailure)

  return {
    /** The items the dump became (one fallback item when the parser fails). */
    postDump: async (rawText: string): Promise<readonly InboxItem[]> =>
      (await request<readonly InboxItemDto[]>('POST', '/inbox/dumps', { rawText, source: 'web' })).map(toInboxItem),
    listInbox: async (): Promise<readonly InboxItem[]> => (await request<readonly InboxItemDto[]>('GET', '/inbox')).map(toInboxItem),
  }
}

export type InboxApi = ReturnType<typeof createInboxApi>

export const inboxApi: InboxApi = createInboxApi()
