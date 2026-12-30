import { Compass, FlaskConical, Inbox, ListChecks, Moon, ReceiptText } from 'lucide-react'
import { WakingNotice } from '@/components/WakingNotice'
import { BillsMonthView } from '@/features/bills/components/BillsMonthView'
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
    id: 'waking-notice',
    label: 'Waking notice preview',
    icon: <Moon className="size-4" aria-hidden="true" />,
    devOnly: true,
    render: () => (
      <div className="p-4 md:p-8">
        <h1 className="font-heading text-4xl font-semibold tracking-tight">Waking notice</h1>
        <div className="mt-6 grid gap-6">
          {(['waking', 'gave-up'] as const).map((phase) => (
            <div key={phase} className="[&>section]:static [&>section]:mx-auto [&>section]:w-full [&>section]:translate-x-0">
              <WakingNotice phase={phase} onRetry={() => undefined} />
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: 'playground',
    label: 'Playground',
    icon: <FlaskConical className="size-4" aria-hidden="true" />,
    adminOnly: true,
    render: () => <PlaygroundScreen />,
  },
]
