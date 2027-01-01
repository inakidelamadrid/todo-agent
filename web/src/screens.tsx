import { Compass, FlaskConical, Inbox, ListChecks, ReceiptText, Wallet } from 'lucide-react'
import { BillsMonthView } from '@/features/bills/components/BillsMonthView'
import { ExpensesScreen } from '@/features/expenses/ExpensesScreen'
import { InboxScreen } from '@/features/inbox/InboxScreen'
import { NowScreen } from '@/features/now/NowScreen'
import { PlaygroundScreen } from '@/features/playground/PlaygroundScreen'
import { TasksScreen } from '@/features/tasks/TasksScreen'
import type { ScreenDef } from '@/lib/screen'

/** Every screen, declared once. The first entry is the default. */
export const screens: readonly ScreenDef[] = [
  { id: 'bills', label: 'Bills', icon: <ReceiptText className="size-4" aria-hidden="true" />, group: 'money', render: () => <BillsMonthView /> },
  { id: 'expenses', label: 'Expenses', icon: <Wallet className="size-4" aria-hidden="true" />, group: 'money', render: () => <ExpensesScreen /> },
  { id: 'inbox', label: 'Inbox', icon: <Inbox className="size-4" aria-hidden="true" />, group: 'plan', render: () => <InboxScreen /> },
  { id: 'tasks', label: 'Tasks', icon: <ListChecks className="size-4" aria-hidden="true" />, group: 'plan', render: () => <TasksScreen /> },
  { id: 'now', label: 'What now?', icon: <Compass className="size-4" aria-hidden="true" />, group: 'plan', render: () => <NowScreen /> },
  {
    id: 'playground',
    label: 'Playground',
    icon: <FlaskConical className="size-4" aria-hidden="true" />,
    group: 'other',
    adminOnly: true,
    render: () => <PlaygroundScreen />,
  },
]
