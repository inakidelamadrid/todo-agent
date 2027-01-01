import { RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatMoney } from '@/features/bills/model/schedule'
import type { Currency } from '@/features/bills/model/types'
import { paymentTypeLabel } from '@/lib/paymentType'
import { cn } from '@/lib/utils'
import { formatExpenseDay, type ExpenseDayGroup } from '../model/list'
import { CATEGORY_LABEL, type Expense } from '../model/types'
import type { ExpensesStatus } from '../store/useExpensesStore'

interface Props {
  readonly status: ExpensesStatus
  readonly error: string | null
  readonly groups: readonly ExpenseDayGroup[]
  readonly currency: Currency
  readonly filtered: boolean
  readonly emptyTitle: string
  readonly onRetry: () => void
  readonly onClearFilters: () => void
  readonly onEdit: (item: Expense) => void
}

const Skeleton = () => (
  <div className="overflow-hidden rounded-xl border bg-card" aria-busy="true" aria-label="Loading expenses">
    {[0, 1, 2, 3, 4].map((row) => (
      <div key={row} className="flex items-center gap-4 border-t px-4 py-4 first:border-t-0 md:px-6">
        <div className="flex flex-1 flex-col gap-2">
          <div className="h-4 w-40 max-w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
          <div className="h-3 w-28 animate-pulse rounded bg-muted motion-reduce:animate-none" />
        </div>
        <div className="h-4 w-20 animate-pulse rounded bg-muted motion-reduce:animate-none" />
      </div>
    ))}
  </div>
)

const Description = ({ item }: { readonly item: Expense }) => (
  <div className="min-w-0">
    <div className="flex flex-wrap items-center gap-2">
      <p className="font-semibold">{item.description}</p>
      {item.billId && <span className="label-caps rounded-sm border px-1.5 py-0.5 text-[0.65rem] text-muted-foreground">Bill</span>}
    </div>
    {item.note && <p className="mt-0.5 text-sm text-muted-foreground">{item.note}</p>}
  </div>
)

export const ExpenseList = ({ status, error, groups, currency, filtered, emptyTitle, onRetry, onClearFilters, onEdit }: Props) => {
  const loading = status === 'idle' || status === 'loading'
  if (status === 'error') {
    return (
      <section role="alert" className="flex flex-col items-start gap-4 rounded-xl border bg-card px-4 py-8 md:flex-row md:items-center md:px-6">
        <p className="flex-1 text-muted-foreground">{error ?? 'Couldn’t load expenses.'}</p>
        <Button variant="outline" className="max-md:h-11" onClick={onRetry}><RotateCw aria-hidden="true" />Try again</Button>
      </section>
    )
  }
  if (loading && groups.length === 0) return <Skeleton />
  if (groups.length === 0) {
    return (
      <section className="rounded-xl border bg-card px-4 py-12 text-center md:px-6">
        <h2 className="font-heading text-xl font-semibold">{filtered ? 'Nothing matches these filters.' : emptyTitle}</h2>
        {filtered
          ? <Button variant="ghost" className="mt-3 max-md:h-11" onClick={onClearFilters}>Clear filters</Button>
          : <p className="mt-2 text-muted-foreground">Expenses you add on these days show up here.</p>}
      </section>
    )
  }

  return (
    <div className={cn('overflow-hidden rounded-xl border bg-card transition-opacity', loading && 'opacity-60')} aria-busy={loading}>
      <div className="hidden grid-cols-[minmax(0,1fr)_10rem_9rem_8rem] gap-4 border-b px-6 py-3 md:grid">
        {['Expense', 'Category', 'Paid with'].map((label) => <span key={label} className="label-caps text-xs text-muted-foreground">{label}</span>)}
        <span className="label-caps text-right text-xs text-muted-foreground">Amount</span>
      </div>
      {groups.map((group) => (
        <section key={group.day}>
          <div className="flex items-center justify-between gap-3 border-t bg-muted/50 px-4 py-2 first:border-t-0 md:px-6">
            <h2 className="label-caps text-xs text-muted-foreground tabular">
              {formatExpenseDay(group.day)} · {group.items.length} {group.items.length === 1 ? 'expense' : 'expenses'}
            </h2>
            <span className="text-sm font-semibold tabular">{formatMoney(group.totalCents, currency)}</span>
          </div>
          <ul className="border-t">
            {group.items.map((item) => (
              <li key={item.id} className="border-t first:border-t-0">
                <button type="button" aria-label={`Edit ${item.description}`} onClick={() => onEdit(item)} className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 text-left outline-none transition-colors hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:grid-cols-[minmax(0,1fr)_10rem_9rem_8rem] md:gap-4 md:px-6">
                  <div>
                    <Description item={item} />
                    <p className="mt-0.5 text-sm text-muted-foreground md:hidden">{CATEGORY_LABEL[item.category]} · {paymentTypeLabel(item.paymentType)}</p>
                  </div>
                  <span className="hidden text-sm md:block">{CATEGORY_LABEL[item.category]}</span>
                  <span className="hidden text-sm md:block">{paymentTypeLabel(item.paymentType)}</span>
                  <span className="text-right font-semibold tabular">{formatMoney(item.amountCents, currency)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
