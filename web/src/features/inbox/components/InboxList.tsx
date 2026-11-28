import { RotateCw } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { inboxHeader } from '../model/inboxHeader'
import type { InboxItem } from '../model/types'
import { InboxZero } from './InboxZero'

export interface InboxListProps {
  readonly status: 'loading' | 'error' | 'ready'
  readonly errorMessage?: string
  readonly items: readonly InboxItem[]
  /** FE-044 puts Accept all here. */
  readonly header?: ReactNode
  readonly renderItem: (item: InboxItem) => ReactNode
  readonly onRetry: () => void
}

const Panel = ({ label, header, busy, children }: {
  readonly label: string
  readonly header?: ReactNode
  readonly busy?: boolean
  readonly children: ReactNode
}) => (
  <section aria-labelledby="inbox-heading" aria-busy={busy || undefined} className="flex flex-col gap-3">
    <div className="flex min-h-8 items-center justify-between gap-3">
      <h2 id="inbox-heading" className="label-caps tabular text-xs text-muted-foreground">
        {label}
      </h2>
      {header}
    </div>
    {children}
  </section>
)

const Bar = ({ className }: { readonly className?: string }) => (
  <div className={cn('animate-pulse rounded-md bg-muted motion-reduce:animate-none', className)} />
)

const Skeleton = () => (
  <Panel label="Inbox" busy>
    <span className="sr-only">Loading your inbox</span>
    {[0, 1, 2].map((i) => (
      <div key={i} className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-4 md:px-6">
        <div className="flex justify-between">
          <Bar className="h-3 w-12" />
          <Bar className="h-2 w-8" />
        </div>
        <Bar className="h-4 w-64 max-w-full" />
        <Bar className="h-3 w-40" />
      </div>
    ))}
  </Panel>
)

export const InboxList = ({ status, errorMessage, items, header, renderItem, onRetry }: InboxListProps) => {
  if (status === 'loading') return <Skeleton />

  if (status === 'error') {
    return (
      <Panel label="Inbox">
        <div role="alert" className="flex flex-col items-start gap-4 rounded-xl border bg-card px-4 py-8 md:flex-row md:items-center md:px-6">
          <p className="flex-1 leading-relaxed">
            Couldn’t load your inbox.{' '}
            <span className="text-muted-foreground">{errorMessage ?? 'Check that the API is running, then try again.'}</span>
          </p>
          <Button variant="outline" onClick={onRetry} className="max-md:h-11">
            <RotateCw aria-hidden="true" />
            Try again
          </Button>
        </div>
      </Panel>
    )
  }

  if (items.length === 0) {
    return (
      <Panel label={inboxHeader(0)}>
        <div className="rounded-xl border bg-card">
          <InboxZero />
        </div>
      </Panel>
    )
  }

  return (
    <Panel label={inboxHeader(items.length)} header={header}>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.id}>{renderItem(item)}</li>
        ))}
      </ul>
    </Panel>
  )
}
