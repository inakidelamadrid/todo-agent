import { create } from 'zustand'
import { type AcceptAllResult, type InboxApi, inboxApi, isApiError, type SnoozeOption, type TaskEdits } from '../api/client'
import { removeItem, restoreItems } from '../model/transitions'
import type { DateKey, InboxItem } from '../model/types'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface LoadError {
  /** 0 = API unreachable, otherwise the HTTP status. */
  readonly status: number
  readonly message: string
}

/** `done`: the API agreed. `gone`: someone else already triaged it (409), so the list was reloaded. */
export type Outcome = 'done' | 'gone'

export interface InboxState {
  readonly items: readonly InboxItem[]
  readonly status: LoadStatus
  readonly error: LoadError | null
  readonly busyIds: ReadonlySet<string>
}

export interface InboxActions {
  readonly load: () => Promise<void>
  /** Optimistic; restores the item and rejects on failure. */
  readonly accept: (id: string, edits?: TaskEdits) => Promise<Outcome>
  /** Optimistic; restores the item and rejects on failure. */
  readonly letGo: (id: string) => Promise<Outcome>
  /** Optimistic; restores the item and rejects on failure. */
  readonly snooze: (id: string, option: SnoozeOption, date?: DateKey) => Promise<Outcome>
  /** Accept on the server, then reload so the list matches the transaction. */
  readonly acceptAll: () => Promise<AcceptAllResult>
}

const initial: InboxState = { items: [], status: 'idle', error: null, busyIds: new Set() }

const errorOf = (e: unknown): LoadError => ({
  status: typeof e === 'object' && e !== null && 'status' in e ? Number((e as { status: unknown }).status) : 0,
  message: e instanceof Error ? e.message : 'Something went wrong',
})

const withId = (ids: ReadonlySet<string>, id: string): ReadonlySet<string> => new Set([...ids, id])
const withoutId = (ids: ReadonlySet<string>, id: string): ReadonlySet<string> => new Set([...ids].filter((x) => x !== id))

/** Store factory with an injectable API, so actions are testable without a server. */
export const createInboxStore = (api: InboxApi) =>
  create<InboxState & InboxActions>()((set, get) => {
    const load = async () => {
      // A refresh keeps the current cards on screen instead of flashing the skeleton.
      if (get().status !== 'ready') set({ status: 'loading', error: null })
      try {
        set({ items: await api.listInbox(), status: 'ready', error: null })
      } catch (e) {
        set({ status: 'error', error: errorOf(e) })
      }
    }

    /** Remove now, call the API; a 409 reloads the list, any other failure puts the item back where it was. */
    const optimisticRemove = (call: (id: string) => Promise<unknown>) => async (id: string): Promise<Outcome> => {
      const index = get().items.findIndex((i) => i.id === id)
      if (index === -1 || get().busyIds.has(id)) return 'gone'
      const item = get().items[index]
      set((s) => ({ items: removeItem(s.items, id), busyIds: withId(s.busyIds, id) }))
      try {
        await call(id)
        return 'done'
      } catch (e) {
        if (isApiError(e) && e.status === 409) {
          await load()
          return 'gone'
        }
        set((s) => ({ items: restoreItems(s.items, item, index) }))
        throw e
      } finally {
        set((s) => ({ busyIds: withoutId(s.busyIds, id) }))
      }
    }

    const acceptAll = async (): Promise<AcceptAllResult> => {
      const result = await api.acceptAll()
      await load()
      return result
    }

    return {
      ...initial,
      load,
      acceptAll,
      accept: (id, edits) => optimisticRemove((itemId) => api.acceptItem(itemId, edits))(id),
      letGo: optimisticRemove(api.discardItem),
      snooze: (id, option, date) => optimisticRemove((itemId) => api.snoozeItem(itemId, option, date))(id),
    }
  })

export const useInboxStore = createInboxStore(inboxApi)
