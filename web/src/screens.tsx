import { Compass, FlaskConical, Inbox, ListChecks, ReceiptText, Timer } from 'lucide-react'
import { BillsMonthView } from '@/features/bills/components/BillsMonthView'
import { FocusTimerPreview } from '@/features/focus/components/FocusTimerPreview'
import { InboxScreen } from '@/features/inbox/InboxScreen'
import { NowScreen } from '@/features/now/NowScreen'
import { PlaygroundScreen } from '@/features/playground/PlaygroundScreen'
import { TasksScreen } from '@/features/tasks/TasksScreen'
import type { ScreenDef } from '@/lib/screen'

/** Every screen, declared once. The first entry is the default. */
export const screens: readonly ScreenDef[] = [
  { id: 'bills', label: 'Bills', icon: <ReceiptText className="size-4" aria-hidden="true" />, render: () => <BillsMonthView /> },
  { id: 'inbox', label: 'Inbox', icon: <Inbox className="size-4" aria-hidden="true" />, render: () => <InboxScreen /> },
  { id: 'tasks', label: 'Tasks', icon: <ListChecks className="size-4" aria-hidden="true" />, render: () => <TasksScreen /> },
  { id: 'now', label: 'What now?', icon: <Compass className="size-4" aria-hidden="true" />, render: () => <NowScreen /> },
  {
    id: 'playground',
    label: 'Playground',
    icon: <FlaskConical className="size-4" aria-hidden="true" />,
    adminOnly: true,
    render: () => <PlaygroundScreen />,
  },
  {
    id: 'dev-focus',
    label: 'Focus timer (dev)',
    icon: <Timer className="size-4" aria-hidden="true" />,
    devOnly: true,
    render: () => <FocusTimerPreview />,
  },
]
