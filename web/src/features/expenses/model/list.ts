import { CURRENCIES, type Currency, type DateKey } from '@/features/bills/model/types'
import type { Expense } from './types'

export interface ExpenseDayGroup {
  readonly day: DateKey
  readonly items: readonly Expense[]
  readonly totalCents: number
}

const sum = (items: readonly Expense[]): number => items.reduce((total, item) => total + item.amountCents, 0)

/** Totals stay separate: no currency conversion or mixed-currency sum. */
export const expenseTotals = (items: readonly Expense[]): Readonly<Record<Currency, number>> =>
  Object.fromEntries(CURRENCIES.map((currency) => [currency, sum(items.filter((item) => item.currency === currency))])) as Record<Currency, number>

/** One currency, one group per day, newest day first. */
export const groupExpensesByDay = (items: readonly Expense[], currency: Currency): readonly ExpenseDayGroup[] => {
  const visible = items.filter((item) => item.currency === currency)
  const days = [...new Set(visible.map((item) => item.spentOn))].sort((a, b) => b.localeCompare(a))
  return days.map((day) => {
    const dayItems = visible.filter((item) => item.spentOn === day)
    return { day, items: dayItems, totalCents: sum(dayItems) }
  })
}

export const formatExpenseDay = (day: DateKey): string => {
  const [year, month, date] = day.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year!, month! - 1, date)))
}
