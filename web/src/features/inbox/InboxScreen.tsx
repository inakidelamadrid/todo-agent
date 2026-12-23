import { useEffect, useState } from 'react'
import { CheckCheck, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { toDateKey } from '@/features/bills/model/schedule'
import { useTasksStore } from '@/features/tasks/store/useTasksStore'
import type { SnoozeOption, TaskEdits } from './api/client'
import { EditItemSheet } from './components/EditItemSheet'
import { InboxItemCard } from './components/InboxItemCard'
import { InboxList } from './components/InboxList'
import type { EditableItem } from './model/editForm'
import { autoAcceptableCount } from './model/acceptAll'
import type { DateKey } from './model/types'
import { type LoadError, type Outcome, useInboxStore } from './store/useInboxStore'

const errorMessage = (error: LoadError | null): string | undefined =>
  error && (error.status === 0 || error.status >= 500)
    ? 'The inbox API isn’t answering. Check that it’s running (make api-dev), then try again.'
    : error?.message

const summary = (count: number): string =>
  count === 0 ? 'Nothing to sort.' : `${count} ${count === 1 ? 'thing' : 'things'} to sort`

const viewTasks = { label: 'View', onClick: () => void (window.location.hash = '#tasks') }

const snoozeMessage = (option: SnoozeOption, date?: DateKey): string => {
  if (option === 'tomorrow') return 'Snoozed until tomorrow.'
  if (option === 'later-today') return 'Snoozed for three hours.'
  if (option === 'next-week') return 'Snoozed until next week.'
  return `Snoozed until ${date ?? 'the chosen date'}.`
}

/** `#tasks` loads once; refresh it if it already has, so an accepted task shows up there. */
const refreshTasks = () => {
  if (useTasksStore.getState().status !== 'idle') void useTasksStore.getState().load()
}

/** `#inbox`: Accept and Let go act at once; the store puts a card back if the API fails. */
export const InboxScreen = () => {
  const items = useInboxStore((s) => s.items)
  const status = useInboxStore((s) => s.status)
  const error = useInboxStore((s) => s.error)
  const busyIds = useInboxStore((s) => s.busyIds)
  const { load, accept, letGo, snooze, acceptAll } = useInboxStore.getState()
  const [editing, setEditing] = useState<EditableItem | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [acceptingAll, setAcceptingAll] = useState(false)
  const acceptableCount = autoAcceptableCount(items)

  const acceptAndNotify = async (id: string, edits?: TaskEdits): Promise<Outcome> => {
    const outcome = await accept(id, edits)
    if (outcome === 'done') {
      refreshTasks()
      toast('Added to your tasks.', { action: viewTasks })
    }
    return outcome
  }

  const onAccept = (id: string) => {
    void acceptAndNotify(id).catch(() => toast.error('Couldn’t accept that. It’s back in your inbox.'))
  }

  const onEdit = (item: EditableItem) => {
    setEditing(item)
    setEditOpen(true)
  }

  const onLetGo = (id: string) => {
    letGo(id).then(
      (outcome: Outcome) => {
        if (outcome === 'done') toast('Let go.')
      },
      () => toast.error('Couldn’t let that go. It’s back in your inbox.'),
    )
  }

  const onSnooze = (id: string, option: SnoozeOption, date?: DateKey) => {
    snooze(id, option, date).then(
      (outcome) => { if (outcome === 'done') toast(snoozeMessage(option, date)) },
      () => toast.error('Couldn’t snooze that. It’s back in your inbox.'),
    )
  }

  const onAcceptAll = async () => {
    if (acceptingAll) return
    setAcceptingAll(true)
    try {
      const result = await acceptAll()
      refreshTasks()
      toast(`${result.accepted.length} added to your tasks.`)
    } catch {
      toast.error('Couldn’t accept them. Nothing changed.')
    } finally {
      setAcceptingAll(false)
    }
  }

  useEffect(() => {
    void load()
  }, [load])

  const today = toDateKey(new Date())

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8 [&>*]:min-w-0">
      <header>
        <h1 className="font-heading text-4xl font-semibold tracking-tight md:text-5xl">Inbox</h1>
        <p className="mt-1 text-muted-foreground" aria-live="polite">
          {status === 'ready' ? summary(items.length) : status === 'error' ? 'Inbox unavailable' : 'Loading your inbox…'}
        </p>
      </header>
      <InboxList
        status={status === 'ready' ? 'ready' : status === 'error' ? 'error' : 'loading'}
        errorMessage={errorMessage(error)}
        items={items}
        onRetry={() => void load()}
        header={acceptableCount > 0 ? (
          <Button
            variant="outline"
            size="sm"
            disabled={acceptingAll}
            aria-busy={acceptingAll || undefined}
            onClick={() => void onAcceptAll()}
            className="max-md:h-11"
          >
            {acceptingAll ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <CheckCheck aria-hidden="true" />}
            {acceptingAll ? 'Accepting…' : `Accept all (${acceptableCount})`}
          </Button>
        ) : undefined}
        renderItem={(item) => (
          <InboxItemCard
            item={item}
            today={today}
            busy={busyIds.has(item.id)}
            onAccept={() => onAccept(item.id)}
            onEdit={item.type === 'task' || item.type === 'reminder' ? () => onEdit(item) : undefined}
            onSnooze={(option, date) => onSnooze(item.id, option, date)}
            onLetGo={() => onLetGo(item.id)}
          />
        )}
      />
      {editing && (
        <EditItemSheet
          open={editOpen}
          item={editing}
          onOpenChange={setEditOpen}
          onSave={async (edits) => { await acceptAndNotify(editing.id, edits) }}
        />
      )}
    </div>
  )
}
