import { create } from 'zustand'
import { toDateKey } from '@/features/bills/model/schedule'
import type { Currency } from '@/features/bills/model/types'
import type { PaymentType } from '@/lib/paymentType'
import { expensesApi, type ExpensesApi } from '../api/client'
import { periodOf, periodRange, type Period } from '../model/period'
import type { Expense, ExpenseCategory } from '../model/types'

export type ExpensesStatus = 'idle' | 'loading' | 'ready' | 'error'

interface ExpensesState {
  readonly period: Period
  readonly currency: Currency
  readonly category: ExpenseCategory | null
  readonly paymentType: PaymentType | null
  readonly items: readonly Expense[]
  readonly status: ExpensesStatus
  readonly error: string | null
}

interface ExpensesActions {
  readonly load: () => Promise<void>
  readonly setPeriod: (period: Period) => Promise<void>
  readonly setCurrency: (currency: Currency) => void
  readonly setCategory: (category: ExpenseCategory | null) => Promise<void>
  readonly setPaymentType: (paymentType: PaymentType | null) => Promise<void>
  readonly clearFilters: () => Promise<void>
}

const messageOf = (error: unknown): string => error instanceof Error ? error.message : 'Couldn’t load expenses. Try again.'

/** Injectable client and today keep loading and period rules deterministic in tests. */
export const createExpensesStore = (api: Pick<ExpensesApi, 'listExpenses'>, today = toDateKey(new Date())) =>
  create<ExpensesState & ExpensesActions>()((set, get) => {
    let newestRequest = 0
    return {
      period: periodOf('month', today),
      currency: 'MXN',
      category: null,
      paymentType: null,
      items: [],
      status: 'idle',
      error: null,

      load: async () => {
        const request = ++newestRequest
        const { period, category, paymentType } = get()
        set({ status: 'loading', error: null })
        try {
          const items = await api.listExpenses({
            ...periodRange(period),
            ...(category ? { category } : {}),
            ...(paymentType ? { paymentType } : {}),
          })
          if (request === newestRequest) set({ items, status: 'ready' })
        } catch (error) {
          if (request === newestRequest) set({ status: 'error', error: messageOf(error) })
        }
      },
      setPeriod: (period) => {
        set({ period })
        return get().load()
      },
      setCurrency: (currency) => set({ currency }),
      setCategory: (category) => {
        set({ category })
        return get().load()
      },
      setPaymentType: (paymentType) => {
        set({ paymentType })
        return get().load()
      },
      clearFilters: () => {
        set({ category: null, paymentType: null })
        return get().load()
      },
    }
  })

export const useExpensesStore = createExpensesStore(expensesApi)
