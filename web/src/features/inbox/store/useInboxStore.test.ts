import { describe, expect, it, vi } from 'vitest'
import { ApiError, type InboxApi } from '../api/client'
import { fixtureInbox } from '../fixtures'
import { createInboxStore } from './useInboxStore'

const items = fixtureInbox('2026-11-28')

const fakeApi = (listInbox: InboxApi['listInbox']): InboxApi => ({ listInbox, postDump: vi.fn() }) as unknown as InboxApi

describe('useInboxStore', () => {
  it('load sets items and ready', async () => {
    const store = createInboxStore(fakeApi(vi.fn(async () => items)))
    await store.getState().load()
    expect(store.getState()).toMatchObject({ status: 'ready', items, error: null })
  })

  it('load failure sets error', async () => {
    const store = createInboxStore(fakeApi(vi.fn(async () => Promise.reject(new ApiError(0, 'down')))))
    await store.getState().load()
    expect(store.getState()).toMatchObject({ status: 'error', error: { status: 0, message: 'down' } })
  })

  it('a refresh keeps the list ready while it loads', async () => {
    const list = vi.fn(async () => items)
    const store = createInboxStore(fakeApi(list))
    await store.getState().load()
    const pending = store.getState().load()
    expect(store.getState().status).toBe('ready')
    await pending
    expect(list).toHaveBeenCalledTimes(2)
  })
})
