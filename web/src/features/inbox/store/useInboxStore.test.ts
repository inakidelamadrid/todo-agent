import { describe, expect, it, vi } from 'vitest'
import { ApiError, type InboxApi } from '../api/client'
import { fixtureInbox } from '../fixtures'
import { createInboxStore } from './useInboxStore'

const items = fixtureInbox('2026-11-28')

const fakeApi = (overrides: Partial<InboxApi> = {}): InboxApi =>
  ({
    listInbox: vi.fn(async () => items),
    postDump: vi.fn(),
    acceptItem: vi.fn(async (id: string) => ({ item: items.find((i) => i.id === id)!, task: { id: 't1' } })),
    discardItem: vi.fn(async (id: string) => items.find((i) => i.id === id)!),
    snoozeItem: vi.fn(async (id: string) => items.find((i) => i.id === id)!),
    acceptAll: vi.fn(async () => ({ accepted: [{ itemId: 'i1', taskId: 't1' }], skipped: 4 })),
    ...overrides,
  }) as unknown as InboxApi

const loaded = async (api: InboxApi) => {
  const store = createInboxStore(api)
  await store.getState().load()
  return store
}

const ids = (store: Awaited<ReturnType<typeof loaded>>) => store.getState().items.map((i) => i.id)

describe('useInboxStore', () => {
  it('load sets items and ready', async () => {
    const store = await loaded(fakeApi())
    expect(store.getState()).toMatchObject({ status: 'ready', items, error: null })
  })

  it('load failure sets error', async () => {
    const store = await loaded(fakeApi({ listInbox: vi.fn(async () => Promise.reject(new ApiError(0, 'down'))) }))
    expect(store.getState()).toMatchObject({ status: 'error', error: { status: 0, message: 'down' } })
  })

  it('a refresh keeps the list ready while it loads', async () => {
    const api = fakeApi()
    const store = await loaded(api)
    const pending = store.getState().load()
    expect(store.getState().status).toBe('ready')
    await pending
    expect(api.listInbox).toHaveBeenCalledTimes(2)
  })

  it('accept removes at once, passes edits and stays removed', async () => {
    const api = fakeApi()
    const store = await loaded(api)
    const pending = store.getState().accept('i2', { title: 'Renew it' })
    expect(ids(store)).not.toContain('i2')
    expect(store.getState().busyIds.has('i2')).toBe(true)
    expect(await pending).toBe('done')
    expect(api.acceptItem).toHaveBeenCalledWith('i2', { title: 'Renew it' })
    expect(ids(store)).not.toContain('i2')
    expect(store.getState().busyIds.size).toBe(0)
  })

  it('accept rolls back on failure', async () => {
    const store = await loaded(fakeApi({ acceptItem: vi.fn(async () => Promise.reject(new ApiError(0, 'down'))) }))
    await expect(store.getState().accept('i3')).rejects.toThrow('down')
    expect(store.getState().items).toEqual(items)
    expect(store.getState().busyIds.size).toBe(0)
  })

  it('letGo rolls back on failure to the same position', async () => {
    const store = await loaded(fakeApi({ discardItem: vi.fn(async () => Promise.reject(new ApiError(500, 'boom'))) }))
    await expect(store.getState().letGo('i1')).rejects.toThrow('boom')
    expect(ids(store)).toEqual(['i1', 'i2', 'i3', 'i4', 'i5'])
  })

  it('snooze rolls back on failure', async () => {
    const api = fakeApi({ snoozeItem: vi.fn(async () => Promise.reject(new ApiError(0, 'down'))) })
    const store = await loaded(api)
    const pending = store.getState().snooze('i2', 'tomorrow')
    expect(ids(store)).not.toContain('i2')
    await expect(pending).rejects.toThrow('down')
    expect(api.snoozeItem).toHaveBeenCalledWith('i2', 'tomorrow', undefined)
    expect(store.getState().items).toEqual(items)
    expect(store.getState().busyIds.size).toBe(0)
  })

  it('acceptAll reloads after the server transaction', async () => {
    const listInbox = vi.fn(async () => items)
    const api = fakeApi({ listInbox })
    const store = await loaded(api)
    listInbox.mockResolvedValueOnce(items.filter((item) => item.id !== 'i1'))
    const result = await store.getState().acceptAll()
    expect(api.acceptAll).toHaveBeenCalledOnce()
    expect(listInbox).toHaveBeenCalledTimes(2)
    expect(ids(store)).not.toContain('i1')
    expect(result.accepted).toHaveLength(1)
  })

  it('acceptAll leaves the list unchanged on failure', async () => {
    const api = fakeApi({ acceptAll: vi.fn(async () => Promise.reject(new ApiError(0, 'down'))) })
    const store = await loaded(api)
    await expect(store.getState().acceptAll()).rejects.toThrow('down')
    expect(store.getState().items).toEqual(items)
    expect(api.listInbox).toHaveBeenCalledOnce()
  })

  it('409 reloads instead of rolling back', async () => {
    const listInbox = vi.fn(async () => items)
    const store = await loaded(fakeApi({ listInbox, acceptItem: vi.fn(async () => Promise.reject(new ApiError(409, 'already'))) }))
    listInbox.mockResolvedValueOnce(items.filter((i) => i.id !== 'i1'))
    expect(await store.getState().accept('i1')).toBe('gone')
    expect(listInbox).toHaveBeenCalledTimes(2)
    expect(ids(store)).not.toContain('i1')
  })

  it('ignores a second action on a busy item', async () => {
    const api = fakeApi()
    const store = await loaded(api)
    const first = store.getState().letGo('i1')
    expect(await store.getState().letGo('i1')).toBe('gone')
    await first
    expect(api.discardItem).toHaveBeenCalledTimes(1)
  })
})
