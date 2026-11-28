import { useEffect } from 'react'
import { toDateKey } from '@/features/bills/model/schedule'
import { InboxItemCard } from './components/InboxItemCard'
import { InboxList } from './components/InboxList'
import { type LoadError, useInboxStore } from './store/useInboxStore'

const errorMessage = (error: LoadError | null): string | undefined =>
  error && (error.status === 0 || error.status >= 500)
    ? 'The inbox API isn’t answering. Check that it’s running (make api-dev), then try again.'
    : error?.message

const summary = (count: number): string =>
  count === 0 ? 'Nothing to sort.' : `${count} ${count === 1 ? 'thing' : 'things'} to sort`

/** `#inbox`: read-only until M6 passes the card's action handlers. */
export const InboxScreen = () => {
  const items = useInboxStore((s) => s.items)
  const status = useInboxStore((s) => s.status)
  const error = useInboxStore((s) => s.error)
  const { load } = useInboxStore.getState()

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
        renderItem={(item) => <InboxItemCard item={item} today={today} />}
      />
    </div>
  )
}
