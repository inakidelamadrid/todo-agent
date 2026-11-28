import { FlaskConical, Inbox, ListChecks, PencilLine, ReceiptText } from 'lucide-react'
import { BillsMonthView } from '@/features/bills/components/BillsMonthView'
import { InboxPreview } from '@/features/inbox/components/InboxPreview'
import { QuickAddPreview } from '@/features/inbox/components/QuickAddPreview'
import { PlaygroundScreen } from '@/features/playground/PlaygroundScreen'
import { TasksScreen } from '@/features/tasks/TasksScreen'
import type { ScreenDef } from '@/lib/screen'

/** Every screen, declared once. The first entry is the default. */
export const screens: readonly ScreenDef[] = [
  { id: 'bills', label: 'Bills', icon: <ReceiptText className="size-4" aria-hidden="true" />, render: () => <BillsMonthView /> },
  { id: 'tasks', label: 'Tasks', icon: <ListChecks className="size-4" aria-hidden="true" />, render: () => <TasksScreen /> },
  {
    id: 'playground',
    label: 'Playground',
    icon: <FlaskConical className="size-4" aria-hidden="true" />,
    adminOnly: true,
    render: () => <PlaygroundScreen />,
  },
  {
    id: 'dev-quick-add',
    label: 'Quick add preview',
    icon: <PencilLine className="size-4" aria-hidden="true" />,
    devOnly: true,
    render: () => <QuickAddPreview />,
  },
  {
    id: 'dev-inbox',
    label: 'Inbox preview',
    icon: <Inbox className="size-4" aria-hidden="true" />,
    devOnly: true,
    render: () => <InboxPreview />,
  },
]
