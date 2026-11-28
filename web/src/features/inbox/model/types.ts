import type { DateKey, Energy, TaskContext, TaskSize } from '@/features/tasks/model/types'

export type { DateKey }

export type ItemType = 'task' | 'reminder' | 'note' | 'expense'
export type Confidence = 'high' | 'medium' | 'low'

interface ItemBase {
  readonly id: string
  readonly dumpId: string
  /** What the parser understood; for the fallback item, the dump's own words. */
  readonly summary: string
  readonly confidence: Confidence
  readonly createdAt: string
}

/** Mirrors `InboxItemOut` in `api/app/inbox/schemas.py`, narrowed per `type`, minus `status` and `snoozedUntil`. */
export type InboxItem =
  | (ItemBase & {
      readonly type: 'task'
      readonly size: TaskSize
      readonly energy: Energy
      readonly context: TaskContext
      readonly doDate: DateKey | null
      readonly dueDate: DateKey | null
      readonly firstStep: string
    })
  | (ItemBase & { readonly type: 'reminder'; readonly doDate: DateKey | null })
  | (ItemBase & { readonly type: 'note'; readonly body: string })
  | (ItemBase & { readonly type: 'expense'; readonly amountCents: number; readonly currency: string })
