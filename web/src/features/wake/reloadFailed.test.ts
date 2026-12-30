import { describe, expect, it, vi } from 'vitest'
import { reloadFailed, type ReloadStores } from './reloadFailed'

type Status = 'idle' | 'loading' | 'ready' | 'error'
interface Overrides {
  readonly session?: Status
  readonly bills?: Status
  readonly tasks?: Status
  readonly inbox?: Status
  readonly months?: ReloadStores['bills']['months']
}

const fakeStores = (over: Overrides = {}): ReloadStores => ({
  session: { status: over.session ?? 'idle', load: vi.fn(async () => undefined) },
  bills: {
    billsStatus: over.bills ?? 'idle',
    months: over.months ?? {},
    loadBills: vi.fn(async () => undefined),
    loadMonth: vi.fn(async () => undefined),
  },
  tasks: { status: over.tasks ?? 'idle', load: vi.fn(async () => undefined) },
  inbox: { status: over.inbox ?? 'idle', load: vi.fn(async () => undefined) },
})

describe('reloadFailed', () => {
  it('reloads errors and leaves ready or idle stores alone', async () => {
    const stores = fakeStores({
      session: 'error',
      bills: 'error',
      tasks: 'ready',
      inbox: 'idle',
      months: { '2026-01': 'error', '2026-02': 'error', '2026-03': 'ready' },
    })
    await reloadFailed(stores)
    expect(stores.session.load).toHaveBeenCalledOnce()
    expect(stores.bills.loadBills).toHaveBeenCalledOnce()
    expect(stores.bills.loadMonth).toHaveBeenCalledTimes(2)
    expect(stores.bills.loadMonth).toHaveBeenCalledWith('2026-01', { force: true })
    expect(stores.bills.loadMonth).toHaveBeenCalledWith('2026-02', { force: true })
    expect(stores.tasks.load).not.toHaveBeenCalled()
    expect(stores.inbox.load).not.toHaveBeenCalled()
  })

  it('lets one failing store reject without stopping the others', async () => {
    const stores = fakeStores({ session: 'error', tasks: 'error', inbox: 'error' })
    vi.mocked(stores.session.load).mockRejectedValue(new Error('offline'))
    await expect(reloadFailed(stores)).resolves.toBeUndefined()
    expect(stores.session.load).toHaveBeenCalledOnce()
    expect(stores.tasks.load).toHaveBeenCalledOnce()
    expect(stores.inbox.load).toHaveBeenCalledOnce()
  })
})
