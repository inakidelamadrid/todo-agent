import { create } from 'zustand'
import { type InboxApi, inboxApi } from '../api/client'
import type { InboxItem } from '../model/types'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface LoadError {
  /** 0 = API unreachable, otherwise the HTTP status. */
  readonly status: number
  readonly message: string
}

export interface InboxState {
  readonly items: readonly InboxItem[]
  readonly status: LoadStatus
  readonly error: LoadError | null
}

export interface InboxActions {
  readonly load: () => Promise<void>
}

const initial: InboxState = { items: [], status: 'idle', error: null }

const errorOf = (e: unknown): LoadError => ({
  status: typeof e === 'object' && e !== null && 'status' in e ? Number((e as { status: unknown }).status) : 0,
  message: e instanceof Error ? e.message : 'Something went wrong',
})

/** Store factory with an injectable API, so `load` is testable without a server. Read-only until M6. */
export const createInboxStore = (api: InboxApi) =>
  create<InboxState & InboxActions>()((set, get) => ({
    ...initial,

    load: async () => {
      // A refresh keeps the current cards on screen instead of flashing the skeleton.
      if (get().status !== 'ready') set({ status: 'loading', error: null })
      try {
        set({ items: await api.listInbox(), status: 'ready', error: null })
      } catch (e) {
        set({ status: 'error', error: errorOf(e) })
      }
    },
  }))

export const useInboxStore = createInboxStore(inboxApi)
