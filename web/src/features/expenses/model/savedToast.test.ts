import { describe, expect, it } from 'vitest'
import { savedToast } from './savedToast'
import type { Expense } from './types'

const expense = (over: Partial<Expense> = {}): Expense => ({
  id: 'e1', description: 'Lunch', amountCents: 100, currency: 'MXN', category: 'dining',
  paymentType: 'cash', spentOn: '2027-01-20', note: '', inboxItemId: null, billId: null, billPeriod: null,
  ...over,
})

const view = {
  currency: 'MXN' as const,
  category: null,
  paymentType: null,
  from: '2027-01-01',
  to: '2027-01-31',
  edited: false,
}

describe('savedToast', () => {
  it('announces a plain add and edit', () => {
    expect(savedToast(expense(), view)).toEqual({ title: 'Expense added' })
    expect(savedToast(expense(), { ...view, edited: true })).toEqual({ title: 'Expense updated' })
  })

  it('names the month with its year outside the period', () => {
    expect(savedToast(expense({ spentOn: '2026-11-05' }), view).title).toBe('Saved in November 2026.')
  })

  it('names another currency', () => {
    expect(savedToast(expense({ currency: 'USD' }), view).title).toBe('Saved in USD.')
  })

  it('combines currency and month', () => {
    expect(savedToast(expense({ currency: 'USD', spentOn: '2026-11-05' }), view).title).toBe('Saved in USD, November 2026.')
  })

  it('says when a filter will hide the row', () => {
    expect(savedToast(expense(), { ...view, category: 'groceries' })).toEqual({
      title: 'Expense added',
      description: 'It does not show under the active filters.',
    })
    expect(savedToast(expense({ paymentType: 'credit' }), { ...view, paymentType: 'cash' }).description)
      .toBe('It does not show under the active filters.')
    expect(savedToast(expense(), { ...view, category: 'dining' }).description).toBeUndefined()
  })
})
