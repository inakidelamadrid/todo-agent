import type { TaskInput } from '@/features/tasks/api/client'
import type { Energy, TaskContext, TaskSize } from '@/features/tasks/model/types'
import type { InboxItem } from './types'

export type EditableItem = Extract<InboxItem, { readonly type: 'task' | 'reminder' }>

export interface EditForm {
  readonly title: string
  readonly size: TaskSize
  readonly energy: Energy
  readonly context: TaskContext
  readonly plannedFor: string
  readonly due: string
  readonly firstStep: string
}

export type FieldErrors = Partial<Record<keyof EditForm, string>>

/** The same defaults the API uses when a reminder becomes a task. */
export const formFromItem = (item: EditableItem): EditForm => ({
  title: item.summary,
  size: item.type === 'task' ? item.size : 'XS',
  energy: item.type === 'task' ? item.energy : 'medium',
  context: item.type === 'task' ? item.context : 'anywhere',
  plannedFor: item.doDate ?? '',
  due: item.type === 'task' ? (item.dueDate ?? '') : (item.doDate ?? ''),
  firstStep: item.type === 'task' ? item.firstStep : '',
})

export const validate = (form: EditForm): FieldErrors => ({
  ...(!form.title.trim()
    ? { title: 'Give the task a title.' }
    : form.title.trim().length > 120
      ? { title: 'Keep the title to 120 characters or fewer.' }
      : {}),
  ...(form.firstStep.trim().length > 200 ? { firstStep: 'Keep the first step to 200 characters or fewer.' } : {}),
})

/** Only overrides that differ from the parsed item; empty dates become explicit nulls. */
export const toEdits = (form: EditForm, item: EditableItem): Partial<TaskInput> => {
  const original = formFromItem(item)
  const title = form.title.trim()
  const firstStep = form.firstStep.trim()
  return {
    ...(title !== original.title ? { title } : {}),
    ...(form.size !== original.size ? { size: form.size } : {}),
    ...(form.energy !== original.energy ? { energy: form.energy } : {}),
    ...(form.context !== original.context ? { context: form.context } : {}),
    ...(form.plannedFor !== original.plannedFor ? { doDate: form.plannedFor || null } : {}),
    ...(form.due !== original.due ? { dueDate: form.due || null } : {}),
    ...(firstStep !== original.firstStep ? { firstStep } : {}),
  }
}
