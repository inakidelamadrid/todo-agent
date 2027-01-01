import { handleAuthFailure } from '@/features/auth/authFailure'
import type { Currency, DateKey } from '@/features/bills/model/types'
import { createRequest, type Fetch } from '@/lib/api'
import { apiGate } from '@/lib/apiGate'
import type { PaymentType } from '@/lib/paymentType'
import { getSessionToken } from '@/lib/sessionToken'
import type { WakeGate } from '@/lib/wakeGate'
import type { Expense, ExpenseCategory, ExpenseInput } from '../model/types'

export { ApiError, isApiError, toFieldErrors, type FieldErrors } from '@/lib/api'

/** Fields the server accepts when changing an expense; absent keys mean "leave it".
 *  A bill-linked expense (`billId` set) accepts only `note` — anything else answers 409 —
 *  while a standalone expense takes any field. Only `paymentType` may be `null`;
 *  another field sent as `null` answers 422. The later editor UI hides or disables
 *  every field but `note` for bill-linked rows. */
export type ExpensePatch = Partial<ExpenseInput>

export interface ExpenseFilters {
  /** Both ends are required: the server refuses one without the other. */
  readonly from: DateKey
  readonly to: DateKey
  readonly currency?: Currency
  readonly category?: ExpenseCategory
  readonly paymentType?: PaymentType
}

/** Pure: only the filters that are set reach the query string. */
const queryOf = ({ from, to, currency, category, paymentType }: ExpenseFilters): string => {
  const params = new URLSearchParams({ from, to })
  if (currency !== undefined) params.set('currency', currency)
  if (category !== undefined) params.set('category', category)
  if (paymentType !== undefined) params.set('paymentType', paymentType)
  return `/expenses?${params.toString()}`
}

/** Shape the API returns: an Expense plus server timestamps. */
interface ExpenseDto extends Expense {
  readonly createdAt?: string
  readonly updatedAt?: string
}

/** Pure: strip server-only fields so the store keeps the shared domain shape. */
export const toExpense = ({
  id,
  description,
  amountCents,
  currency,
  category,
  paymentType,
  spentOn,
  note,
  inboxItemId,
  billId,
  billPeriod,
}: ExpenseDto): Expense => ({ id, description, amountCents, currency, category, paymentType, spentOn, note, inboxItemId, billId, billPeriod })

/** Build the client around an injectable fetch (tests pass a mock). */
export const createExpensesApi = (fetchImpl: Fetch = (...args) => fetch(...args), base = '/api', gate?: WakeGate) => {
  const request = createRequest(fetchImpl, base, getSessionToken, handleAuthFailure, gate)

  return {
    listExpenses: async (filters: ExpenseFilters): Promise<readonly Expense[]> =>
      (await request<readonly ExpenseDto[]>('GET', queryOf(filters))).map(toExpense),
    createExpense: async (input: ExpenseInput): Promise<Expense> => toExpense(await request<ExpenseDto>('POST', '/expenses', input)),
    updateExpense: async (id: string, patch: ExpensePatch): Promise<Expense> =>
      toExpense(await request<ExpenseDto>('PATCH', `/expenses/${encodeURIComponent(id)}`, patch)),
    deleteExpense: (id: string): Promise<void> => request<void>('DELETE', `/expenses/${encodeURIComponent(id)}`),
  }
}

export type ExpensesApi = ReturnType<typeof createExpensesApi>

export const expensesApi: ExpensesApi = createExpensesApi(undefined, undefined, apiGate)
