import { describe, expect, it, vi } from 'vitest'
import type { ExpensesApi } from '../api/client'
import { periodOf, shiftPeriod } from '../model/period'
import type { Expense } from '../model/types'
import { createExpensesStore } from './useExpensesStore'

const TODAY = '2027-01-21'
const item = (id: string): Expense => ({
  id, description: id, amountCents: 100, currency: 'MXN', category: 'dining', paymentType: 'cash',
  spentOn: TODAY, note: '', inboxItemId: null, billId: null, billPeriod: null,
})
const deferred = <T,>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}

describe('expenses store', () => {
  it('changing the period reloads', async () => {
    const listExpenses = vi.fn(async () => [])
    const store = createExpensesStore({ listExpenses }, TODAY)
    await store.getState().load()
    await store.getState().setPeriod(periodOf('week', TODAY))
    expect(listExpenses).toHaveBeenCalledTimes(2)
    expect(listExpenses).toHaveBeenLastCalledWith({ from: '2027-01-18', to: '2027-01-24' })
  })

  it('a slow answer for an old period is ignored', async () => {
    const old = deferred<readonly Expense[]>()
    const current = deferred<readonly Expense[]>()
    const listExpenses: ExpensesApi['listExpenses'] = vi.fn()
      .mockImplementationOnce(() => old.promise)
      .mockImplementationOnce(() => current.promise)
    const store = createExpensesStore({ listExpenses }, TODAY)
    const first = store.getState().load()
    const second = store.getState().setPeriod(shiftPeriod(store.getState().period, -1))
    current.resolve([item('current')])
    await second
    old.resolve([item('old')])
    await first
    expect(store.getState()).toMatchObject({ items: [item('current')], status: 'ready' })
  })

  it('a failed load keeps the filters', async () => {
    const listExpenses = vi.fn(async () => [])
    const store = createExpensesStore({ listExpenses }, TODAY)
    await store.getState().setCategory('dining')
    await store.getState().setPaymentType('cash')
    listExpenses.mockRejectedValueOnce(new Error('API unavailable'))
    await store.getState().load()
    expect(store.getState()).toMatchObject({ category: 'dining', paymentType: 'cash', status: 'error', error: 'API unavailable' })
    expect(listExpenses).toHaveBeenLastCalledWith({ from: '2027-01-01', to: '2027-01-31', category: 'dining', paymentType: 'cash' })
  })

  it('changing currency does not reload or drop the other currency', async () => {
    const listExpenses = vi.fn(async () => [item('mxn'), { ...item('usd'), currency: 'USD' as const }])
    const store = createExpensesStore({ listExpenses }, TODAY)
    await store.getState().load()
    store.getState().setCurrency('USD')
    expect(store.getState()).toMatchObject({ currency: 'USD', items: [item('mxn'), { ...item('usd'), currency: 'USD' }] })
    expect(listExpenses).toHaveBeenCalledTimes(1)
  })
})
