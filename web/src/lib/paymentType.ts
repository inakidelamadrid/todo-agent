/** How a bill or expense was paid; `null` when unknown (EPIC-002 §5.1). */
export type PaymentType = 'credit' | 'debit' | 'cash' | 'transfer' | 'other'

/** The fixed list, shared with the backend's `PaymentType` (api/app/bills/schemas.py). */
export const PAYMENT_TYPES: readonly PaymentType[] = ['credit', 'debit', 'cash', 'transfer', 'other']

const LABELS: Readonly<Record<PaymentType, string>> = {
  credit: 'Credit',
  debit: 'Debit',
  cash: 'Cash',
  transfer: 'Transfer',
  other: 'Other',
}

/** Small label for a select or chip; "Not set" when the caller didn't record how. */
export const paymentTypeLabel = (type: PaymentType | null): string => (type === null ? 'Not set' : LABELS[type])
