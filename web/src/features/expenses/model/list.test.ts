import { describe, expect, it } from 'vitest'
import { expenseTotals, groupExpensesByDay } from './list'
import type { Expense } from './types'

const expense = (over: Partial<Expense> = {}): Expense => ({
  id: 'e1', description: 'Lunch', amountCents: 100, currency: 'MXN', category: 'dining',
  paymentType: 'cash', spentOn: '2027-01-20', note: '', inboxItemId: null, billId: null, billPeriod: null,
  ...over,
})

describe('expense list', () => {
  it('groups by day, newest first, and totals each day', () => {
    const items = [
      expense({ id: 'a', spentOn: '2027-01-19', amountCents: 200 }),
      expense({ id: 'b', spentOn: '2027-01-21', amountCents: 300 }),
      expense({ id: 'c', spentOn: '2027-01-21', amountCents: 400 }),
      expense({ id: 'd', spentOn: '2027-01-21', currency: 'USD', amountCents: 999 }),
    ]
    expect(groupExpensesByDay(items, 'MXN')).toEqual([
      { day: '2027-01-21', items: [items[1], items[2]], totalCents: 700 },
      { day: '2027-01-19', items: [items[0]], totalCents: 200 },
    ])
    expect(expenseTotals(items)).toEqual({ MXN: 900, USD: 999 })
  })
})
