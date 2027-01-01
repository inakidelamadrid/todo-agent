import { toCents } from '@/features/bills/model/schedule'
import type { Currency, DateKey } from '@/features/bills/model/types'
import type { PaymentType } from '@/lib/paymentType'
import type { ExpensePatch } from '../api/client'
import { isApiError } from '../api/client'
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

export type SaveRequest =
  | { readonly expenseId: null; readonly input: ExpenseInput }
  | { readonly expenseId: string; readonly input: ExpensePatch }

export type SubmitPlan = { readonly action: 'close' } | { readonly action: 'save'; readonly request: SaveRequest }

/** Pure: what submit does — save, or close without a request when the edit changed nothing. */
export const submitPlan = (draft: ExpenseDraft, expense: Expense | null): SubmitPlan => {
  if (expense === null) return { action: 'save', request: { expenseId: null, input: fromDraft(draft) } }
  const patch = patchFromDraft(draft, expense)
  return Object.keys(patch).length === 0
    ? { action: 'close' }
    : { action: 'save', request: { expenseId: expense.id, input: patch } }
}

const SERVER_FIELD: Readonly<Record<string, keyof ExpenseDraft>> = {
  description: 'description', amountCents: 'amount', currency: 'currency', category: 'category',
  paymentType: 'paymentType', spentOn: 'spentOn', note: 'note',
}

/** Pure: known 422 keys map onto the draft's fields; unknown keys are ignored. */
export const toFormErrors = (errors: Readonly<Record<string, string>>): ExpenseFormErrors =>
  Object.fromEntries(
    Object.entries(errors).filter(([key]) => key in SERVER_FIELD).map(([key, message]) => [SERVER_FIELD[key], message]),
  ) as ExpenseFormErrors

export interface SaveFailure {
  readonly fields: ExpenseFormErrors
  readonly toast?: { readonly title: string; readonly description: string }
}

/** Pure: which server errors the form can show, and what to say when nothing can.
 *  A bill-linked form renders only the note, so its 422s on hidden fields reach the toast instead. */
export const saveFailure = (error: unknown, expense: Expense | null): SaveFailure => {
  const title = expense ? 'Changes didn’t save' : 'Expense wasn’t added'
  if (!isApiError(error)) return { fields: {}, toast: { title, description: 'Something went wrong. Try again.' } }
  const visible: readonly string[] = expense?.billId ? ['note'] : Object.values(SERVER_FIELD)
  const fields = Object.fromEntries(
    Object.entries(toFormErrors(error.fieldErrors)).filter(([key]) => visible.includes(key)),
  ) as ExpenseFormErrors
  return Object.keys(fields).length > 0
    ? { fields }
    : {
        fields,
        toast: !expense && error.maybeSaved
          ? { title: 'The expense may have been added', description: 'Check your expenses before adding it again.' }
          : { title, description: error.message },
      }
}

/** Pure: a dismissal while the request is in flight would unmount the form and lose the draft. */
export const ignoresClose = (next: boolean, saving: boolean): boolean => !next && saving
