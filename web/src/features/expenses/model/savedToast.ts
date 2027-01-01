import type { Currency, DateKey } from '@/features/bills/model/types'
import type { PaymentType } from '@/lib/paymentType'
import type { Expense, ExpenseCategory } from './types'

export interface SavedToast {
  readonly title: string
  readonly description?: string
}

export interface SavedView {
  readonly currency: Currency
  readonly category: ExpenseCategory | null
  readonly paymentType: PaymentType | null
  readonly from: DateKey
  readonly to: DateKey
  readonly edited: boolean
}

/** Pure: how a finished save should be announced, including when the row will not appear in the view. */
export const savedToast = (saved: Expense, view: SavedView): SavedToast => {
  const outside = saved.spentOn < view.from || saved.spentOn > view.to
  const inAnotherCurrency = saved.currency !== view.currency
  const offFilters = (view.category !== null && saved.category !== view.category)
    || (view.paymentType !== null && saved.paymentType !== view.paymentType)
  const month = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(
    new Date(`${saved.spentOn}T00:00:00Z`),
  )
  const where = [
    ...(inAnotherCurrency ? [saved.currency] : []),
    ...(outside ? [`${month} ${saved.spentOn.slice(0, 4)}`] : []),
  ].join(', ')
  return {
    title: where ? `Saved in ${where}.` : view.edited ? 'Expense updated' : 'Expense added',
    ...(offFilters ? { description: 'It does not show under the active filters.' } : {}),
  }
}
