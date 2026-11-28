import { useState } from 'react'
import { toDateKey } from '@/features/bills/model/schedule'
import { cn } from '@/lib/utils'
import { fixtureInbox } from '../fixtures'
import { InboxItemCard } from './InboxItemCard'
import { InboxList, type InboxListProps } from './InboxList'

type PreviewState = InboxListProps['status'] | 'empty'

const STATES: readonly PreviewState[] = ['loading', 'error', 'empty', 'ready']

const noop = () => {}

/** Dev-only `#dev-inbox`: cards and list states against fixtures. FE-041 removes it. */
export const InboxPreview = () => {
  const today = toDateKey(new Date())
  const [state, setState] = useState<PreviewState>('ready')
  const [withActions, setWithActions] = useState(false)
  const items = fixtureInbox(today)

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="label-caps text-3xl md:text-4xl">Inbox preview</h1>
        <div role="group" aria-label="Preview state" className="flex gap-1 rounded-lg border p-1">
          {STATES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={state === s}
              onClick={() => setState(s)}
              className={cn(
                'label-caps rounded-md px-2.5 py-1 text-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                state === s ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </header>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <input type="checkbox" checked={withActions} onChange={(e) => setWithActions(e.target.checked)} />
        Pass action handlers (M6/M7); the second card is busy
      </label>
      <InboxList
        status={state === 'empty' ? 'ready' : state}
        items={state === 'empty' ? [] : items}
        onRetry={() => setState('ready')}
        renderItem={(item) =>
          withActions ? (
            <InboxItemCard item={item} today={today} busy={item.id === 'i2'} onAccept={noop} onEdit={noop} onSnooze={noop} onLetGo={noop} />
          ) : (
            <InboxItemCard item={item} today={today} />
          )
        }
      />
    </div>
  )
}
