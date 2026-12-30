import { handleAuthFailure } from '@/features/auth/authFailure'
import { createRequest, type Fetch, type GetToken } from '@/lib/api'
import { apiGate } from '@/lib/apiGate'
import { getSessionToken } from '@/lib/sessionToken'
import type { WakeGate } from '@/lib/wakeGate'
import { toTask } from '@/features/tasks/api/client'
import type { Energy, Task, TaskContext, TaskSize } from '@/features/tasks/model/types'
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

/** Overrides applied on accept; mirrors `TaskEdits` in `api/app/inbox/schemas.py`. */
export type TaskEdits = Partial<Pick<Task, 'title' | 'size' | 'energy' | 'context' | 'doDate' | 'dueDate' | 'firstStep'>>
export type SnoozeOption = 'later-today' | 'tomorrow' | 'next-week' | 'date'

export interface Accepted {
  readonly item: InboxItem
  readonly task: Task
}

export interface AcceptAllResult {
  readonly accepted: readonly { readonly itemId: string; readonly taskId: string }[]
  readonly skipped: number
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
  gate?: WakeGate,
) => {
  const request = createRequest(fetchImpl, base, getToken, handleAuthFailure, gate)

  return {
    /** The items the dump became (one fallback item when the parser fails). */
    postDump: async (rawText: string): Promise<readonly InboxItem[]> =>
      (await request<readonly InboxItemDto[]>('POST', '/inbox/dumps', { rawText, source: 'web' })).map(toInboxItem),
    listInbox: async (): Promise<readonly InboxItem[]> => (await request<readonly InboxItemDto[]>('GET', '/inbox')).map(toInboxItem),
    /** Creates the task; `409` when the item is already triaged or can't become a task. */
    acceptItem: async (id: string, edits?: TaskEdits): Promise<Accepted> => {
      const res = await request<{ readonly item: InboxItemDto; readonly task: Parameters<typeof toTask>[0] }>('POST', `/inbox/${id}/accept`, edits)
      return { item: toInboxItem(res.item), task: toTask(res.task) }
    },
    /** Idempotent; `409` when the item was already accepted. */
    discardItem: async (id: string): Promise<InboxItem> => toInboxItem(await request<InboxItemDto>('POST', `/inbox/${id}/discard`)),
    snoozeItem: async (id: string, option: SnoozeOption, date?: DateKey): Promise<InboxItem> =>
      toInboxItem(await request<InboxItemDto>('POST', `/inbox/${id}/snooze`, { option, ...(date === undefined ? {} : { date }) })),
    acceptAll: async (minConfidence = 0.8): Promise<AcceptAllResult> =>
      request<AcceptAllResult>('POST', `/inbox/accept-all?minConfidence=${minConfidence}`),
  }
}

export type InboxApi = ReturnType<typeof createInboxApi>

export const inboxApi: InboxApi = createInboxApi(undefined, undefined, undefined, apiGate)
