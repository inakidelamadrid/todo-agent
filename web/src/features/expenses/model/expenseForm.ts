import { toCents } from '@/features/bills/model/schedule'
import type { Currency, DateKey } from '@/features/bills/model/types'
import type { PaymentType } from '@/lib/paymentType'
import type { Expense, ExpenseCategory, ExpenseInput } from './types'

export interface ExpenseDraft {
  readonly description: string
  readonly amount: string
  readonly currency: Currency
  readonly category: ExpenseCategory
  readonly paymentType: PaymentType | null
  readonly spentOn: DateKey
  readonly note: string
}

export type ExpenseFormErrors = Partial<Record<keyof ExpenseDraft, string>>

export const toDraft = (expense: Expense | null, currency: Currency, today: DateKey): ExpenseDraft => expense
  ? {
      description: expense.description,
      amount: (expense.amountCents / 100).toFixed(2),
      currency: expense.currency,
      category: expense.category,
      paymentType: expense.paymentType,
      spentOn: expense.spentOn,
      note: expense.note,
    }
  : { description: '', amount: '', currency, category: 'other', paymentType: null, spentOn: today, note: '' }

export const validateExpense = (draft: ExpenseDraft, today: DateKey): ExpenseFormErrors => {
  const cents = toCents(draft.amount)
  return {
    ...(!draft.description.trim()
      ? { description: 'Say what it was, like “Coffee”.' }
      : draft.description.trim().length > 120 ? { description: 'Keep the description to 120 characters or fewer.' } : {}),
    ...(cents === null || cents <= 0
      ? { amount: 'Enter an amount above zero, like 65.00.' }
      : cents > 1_000_000_000 ? { amount: 'Keep the amount to 10,000,000.00 or less.' } : {}),
    ...(!draft.spentOn || draft.spentOn > today ? { spentOn: 'Pick today or an earlier day.' } : {}),
    ...(draft.note.trim().length > 200 ? { note: 'Keep the note to 200 characters or fewer.' } : {}),
  }
}

export const fromDraft = (draft: ExpenseDraft): ExpenseInput => ({
  description: draft.description.trim(),
  amountCents: toCents(draft.amount) ?? 0,
  currency: draft.currency,
  category: draft.category,
  paymentType: draft.paymentType,
  spentOn: draft.spentOn,
  note: draft.note.trim(),
})

const FIELDS = ['description', 'amountCents', 'currency', 'category', 'paymentType', 'spentOn', 'note'] as const

/** Standalone edits send only changes: an empty patch when nothing changed; bill-linked expenses accept only their note. */
export const patchFromDraft = (draft: ExpenseDraft, original: Expense): Partial<ExpenseInput> => {
  const next = fromDraft(draft)
  if (original.billId) return next.note === original.note ? {} : { note: next.note }
  return Object.fromEntries(FIELDS.filter((key) => next[key] !== original[key]).map((key) => [key, next[key]]))
}
