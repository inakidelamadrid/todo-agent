import { useSessionStore, type SessionState } from '@/features/auth/useSessionStore'
import { type BillsActions, type BillsState, useBillsStore } from '@/features/bills/store/useBillsStore'
import { useInboxStore, type InboxActions, type InboxState } from '@/features/inbox/store/useInboxStore'
import { useTasksStore, type TasksActions, type TasksState } from '@/features/tasks/store/useTasksStore'
import type { MonthKey } from '@/features/bills/model/types'

export interface ReloadStores {
  readonly session: Pick<SessionState, 'status' | 'load'>
  readonly bills: Pick<BillsState & BillsActions, 'billsStatus' | 'months' | 'loadBills' | 'loadMonth'>
  readonly tasks: Pick<TasksState & TasksActions, 'status' | 'load'>
  readonly inbox: Pick<InboxState & InboxActions, 'status' | 'load'>
}

const currentStores = (): ReloadStores => ({
  session: useSessionStore.getState(),
  bills: useBillsStore.getState(),
  tasks: useTasksStore.getState(),
  inbox: useInboxStore.getState(),
})

/** Retry only failed loads. Form state is separate and stays untouched. */
export const reloadFailed = async (stores: ReloadStores = currentStores()): Promise<void> => {
  const loads: Promise<void>[] = []
  if (stores.session.status === 'error') loads.push(stores.session.load())
  if (stores.bills.billsStatus === 'error') loads.push(stores.bills.loadBills())
  if (stores.tasks.status === 'error') loads.push(stores.tasks.load())
  if (stores.inbox.status === 'error') loads.push(stores.inbox.load())
  Object.entries(stores.bills.months).forEach(([month, status]) => {
    if (status === 'error') loads.push(stores.bills.loadMonth(month as MonthKey, { force: true }))
  })
  await Promise.allSettled(loads)
}
