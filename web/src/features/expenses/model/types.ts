import type { Currency, DateKey } from '@/features/bills/model/types'
import type { PaymentType } from '@/lib/paymentType'

/** One fixed list of categories (EPIC-002 §5.1); a bill's `line` is its expense's category. */
export type ExpenseCategory =
  | 'groceries'
  | 'dining'
  | 'transport'
  | 'fuel'
  | 'health'
  | 'kids'
  | 'home'
  | 'personal-care'
  | 'entertainment'
  | 'shopping'
  | 'travel'
  | 'gifts'
  | 'education'
  | 'other'
  // Shared with bills, kept in sync with `Line`.
  | 'utilities'
  | 'telecom'
  | 'streaming'
  | 'software'

/** Matches `ExpenseCategory` in `api/app/expenses/schemas.py` word for word. */
export const CATEGORIES: readonly ExpenseCategory[] = [
  'groceries',
  'dining',
  'transport',
  'fuel',
  'health',
  'kids',
  'home',
  'personal-care',
  'entertainment',
  'shopping',
  'travel',
  'gifts',
  'education',
  'other',
  'utilities',
  'telecom',
  'streaming',
  'software',
]

export const CATEGORY_LABEL: Readonly<Record<ExpenseCategory, string>> = {
  groceries: 'Groceries',
  dining: 'Dining',
  transport: 'Transport',
  fuel: 'Fuel',
  health: 'Health',
  kids: 'Kids',
  home: 'Home',
  'personal-care': 'Personal care',
  entertainment: 'Entertainment',
  shopping: 'Shopping',
  travel: 'Travel',
  gifts: 'Gifts',
  education: 'Education',
  other: 'Other',
  utilities: 'Utilities',
  telecom: 'Telecom',
  streaming: 'Streaming',
  software: 'Software',
}

/** What the user spent on; `spentOn` is today or earlier (Mexico City). */
export interface Expense {
  readonly id: string
  /** 1–120 characters, trimmed. */
  readonly description: string
  /** In cents, 1–1 000 000 000. */
  readonly amountCents: number
  readonly currency: Currency
  readonly category: ExpenseCategory
  /** `null` when the caller didn't record how it was paid. */
  readonly paymentType: PaymentType | null
  readonly spentOn: DateKey
  /** 0–200 characters. */
  readonly note: string
  /** Set when an inbox item was parsed into this expense. */
  readonly inboxItemId: string | null
  /** Set when the expense came from a bill payment; such expenses accept only `note` changes. */
  readonly billId: string | null
  /** The bill period the payment settled, `YYYY-MM`. */
  readonly billPeriod: string | null
}

/** Fields the server accepts when creating an expense (the server owns `id` and the bill links). */
export type ExpenseInput = Omit<Expense, 'id' | 'inboxItemId' | 'billId' | 'billPeriod'>
