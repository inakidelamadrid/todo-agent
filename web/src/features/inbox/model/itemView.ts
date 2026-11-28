import { formatMoney } from '@/features/bills/model/schedule'
import { CONTEXT_LABEL } from '@/features/tasks/model/taskRow'
import { type DateLabel, dateLabel, SIZE_LABEL } from '@/features/tasks/model/tasks'
import type { Energy, TaskContext } from '@/features/tasks/model/types'
import type { Confidence, DateKey, InboxItem, ItemType } from './types'

export const TYPE_LABEL: Readonly<Record<ItemType, string>> = {
  task: 'Task',
  reminder: 'Reminder',
  note: 'Note',
  expense: 'Expense',
}

const CONFIDENCE_TEXT: Readonly<Record<Confidence, string>> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
}

/** Filled dots out of three. */
export const CONFIDENCE_DOTS: Readonly<Record<Confidence, number>> = { high: 3, medium: 2, low: 1 }

const ENERGY_LABEL: Readonly<Record<Energy, string>> = {
  low: 'Low energy',
  medium: 'Some energy',
  high: 'High energy',
}

export type Chip =
  | { readonly kind: 'size'; readonly text: string }
  | { readonly kind: 'energy'; readonly text: string }
  | { readonly kind: 'context'; readonly text: string; readonly context: TaskContext }
  | ({ readonly kind: 'date' } & DateLabel)

export interface Amount {
  readonly text: string
  readonly currency: string
}

export interface ItemView {
  readonly typeLabel: string
  readonly confidence: { readonly level: Confidence; readonly dots: number; readonly text: string }
  readonly title: string
  readonly chips: readonly Chip[]
  readonly body: string | null
  readonly amount: Amount | null
  readonly canAccept: boolean
}

/** Pure: `$600.00` with the currency code kept apart as a label; unknown codes still show the number. */
export const formatAmount = (cents: number, currency: string): Amount => ({
  text:
    currency === 'MXN' || currency === 'USD'
      ? formatMoney(cents, currency)
      : new Intl.NumberFormat('en-US', { minimumFractionDigits: 2 }).format(cents / 100),
  currency,
})

const dateChip = (dates: { readonly doDate: DateKey | null; readonly dueDate: DateKey | null }, today: DateKey): readonly Chip[] => {
  const label = dateLabel(dates, today)
  return label ? [{ kind: 'date', ...label }] : []
}

const chipsOf = (item: InboxItem, today: DateKey): readonly Chip[] => {
  switch (item.type) {
    case 'task':
      return [
        { kind: 'size', text: SIZE_LABEL[item.size] },
        { kind: 'energy', text: ENERGY_LABEL[item.energy] },
        { kind: 'context', text: CONTEXT_LABEL[item.context], context: item.context },
        ...dateChip(item, today),
      ]
    case 'reminder':
      return dateChip({ doDate: item.doDate, dueDate: null }, today)
    case 'note':
    case 'expense':
      return []
  }
}

/** Pure: every decision the card shows, so the component only lays it out. */
export const itemView = (item: InboxItem, today: DateKey): ItemView => ({
  typeLabel: TYPE_LABEL[item.type],
  confidence: { level: item.confidence, dots: CONFIDENCE_DOTS[item.confidence], text: CONFIDENCE_TEXT[item.confidence] },
  title: item.summary,
  chips: chipsOf(item, today),
  body: item.type === 'note' ? item.body.trim() || null : null,
  amount: item.type === 'expense' ? formatAmount(item.amountCents, item.currency) : null,
  canAccept: item.type === 'task' || item.type === 'reminder',
})
