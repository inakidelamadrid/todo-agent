import { Check, Globe, Home, type LucideIcon, Monitor, Pencil, Phone, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { TaskContext } from '@/features/tasks/model/types'
import { cn } from '@/lib/utils'
import type { SnoozeOption } from '../api/client'
import { type Chip, itemView } from '../model/itemView'
import { SnoozePopover } from './SnoozePopover'
import type { DateKey, InboxItem } from '../model/types'

export interface InboxItemCardProps {
  readonly item: InboxItem
  readonly today: DateKey
  readonly busy?: boolean
  readonly onAccept?: () => void
  readonly onEdit?: () => void
  readonly onSnooze?: (option: SnoozeOption, date?: DateKey) => void
  readonly onLetGo?: () => void
}

const CONTEXT_ICON: Readonly<Record<TaskContext, LucideIcon>> = {
  home: Home,
  computer: Monitor,
  phone: Phone,
  errand: ShoppingBag,
  anywhere: Globe,
}

const ConfidenceMeter = ({ dots, text, level }: { readonly dots: number; readonly text: string; readonly level: string }) => (
  <span className="flex items-center gap-1" title={text} data-level={level}>
    {[0, 1, 2].map((i) => (
      <span
        key={i}
        aria-hidden="true"
        className={cn(
          'size-1.5 rounded-full border',
          i < dots ? (level === 'low' ? 'border-muted-foreground bg-muted-foreground' : 'border-foreground bg-foreground') : 'border-muted-foreground/60',
        )}
      />
    ))}
    <span className="sr-only">{text}</span>
  </span>
)

const ChipView = ({ chip }: { readonly chip: Chip }) => {
  if (chip.kind === 'size') {
    return <span className="label-caps rounded-sm border px-1.5 py-px text-[0.7rem] text-muted-foreground">{chip.text}</span>
  }
  if (chip.kind === 'context') {
    const Icon = CONTEXT_ICON[chip.context]
    return (
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <Icon className="size-3.5" aria-hidden="true" />
        {chip.text}
      </span>
    )
  }
  if (chip.kind === 'date') {
    return <span className={cn('tabular', chip.tone === 'muted' ? 'text-muted-foreground' : 'text-foreground')}>{chip.text}</span>
  }
  return <span className="text-muted-foreground">{chip.text}</span>
}

/** One parsed item. Buttons render only for the handlers passed, so M5 shows it read-only. */
export const InboxItemCard = ({ item, today, busy = false, onAccept, onEdit, onSnooze, onLetGo }: InboxItemCardProps) => {
  const view = itemView(item, today)
  const hasActions = !!(onAccept || onEdit || onSnooze || onLetGo)
  const action = 'max-md:h-11'

  return (
    <article
      aria-busy={busy || undefined}
      aria-label={`${view.typeLabel}: ${view.title}`}
      className={cn(
        'flex flex-col gap-3 rounded-xl border bg-card px-4 py-4 transition-[opacity,border-color] duration-200 hover:border-foreground/30 md:px-6',
        busy && 'opacity-60',
      )}
    >
      <header className="flex items-center justify-between gap-3">
        <span className="label-caps text-xs text-muted-foreground">{view.typeLabel}</span>
        <ConfidenceMeter {...view.confidence} />
      </header>

      <div className="min-w-0">
        <p className="leading-snug font-semibold break-words">{view.title}</p>
        {view.amount && (
          <p className="mt-1 flex items-baseline gap-1.5">
            <span className="tabular text-lg font-semibold">{view.amount.text}</span>
            <span className="label-caps text-xs text-muted-foreground">{view.amount.currency}</span>
          </p>
        )}
        {view.body && <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{view.body}</p>}
        {view.chips.length > 0 && (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {view.chips.map((chip) => (
              <ChipView key={chip.kind} chip={chip} />
            ))}
          </p>
        )}
      </div>

      {hasActions && (
        <footer className="flex flex-col gap-2 border-t pt-3">
          <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap">
            {onAccept && (
              <Button variant="outline" disabled={busy || !view.canAccept} onClick={onAccept} className={action}>
                <Check aria-hidden="true" />
                Accept
                <span className="sr-only">: {view.title}</span>
              </Button>
            )}
            {onEdit && (
              <Button variant="ghost" disabled={busy} onClick={onEdit} className={action}>
                <Pencil aria-hidden="true" />
                Edit
              </Button>
            )}
            {onSnooze && <SnoozePopover itemName={view.title} disabled={busy} onSnooze={onSnooze} />}
            {onLetGo && (
              <Button variant="ghost" disabled={busy} onClick={onLetGo} className={action}>
                Let go
                <span className="sr-only">: {view.title}</span>
              </Button>
            )}
          </div>
          {onAccept && !view.canAccept && (
            <p className="text-xs text-muted-foreground">Notes and expenses can be accepted in a later update.</p>
          )}
        </footer>
      )}
    </article>
  )
}
