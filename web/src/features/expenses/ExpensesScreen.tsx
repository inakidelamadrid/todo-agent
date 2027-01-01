import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatDay, formatMoney, toDateKey } from '@/features/bills/model/schedule'
import { CURRENCIES, type Currency } from '@/features/bills/model/types'
import { PAYMENT_TYPES, paymentTypeLabel, type PaymentType } from '@/lib/paymentType'
import { expensesApi, type ExpensePatch } from './api/client'
import { ExpenseFormSheet } from './components/ExpenseFormSheet'
import { ExpenseList } from './components/ExpenseList'
import { expenseTotals, groupExpensesByDay } from './model/list'
import { formatPeriod, isCurrentPeriod, periodOf, periodRange, shiftPeriod, type PeriodKind } from './model/period'
import { savedToast } from './model/savedToast'
import { CATEGORIES, CATEGORY_LABEL, type Expense, type ExpenseCategory, type ExpenseInput } from './model/types'
import { useExpensesStore } from './store/useExpensesStore'

interface Option { readonly value: string; readonly label: string }
const categoryOptions: readonly Option[] = [
  { value: 'all', label: 'All categories' },
  ...CATEGORIES.map((category) => ({ value: category, label: CATEGORY_LABEL[category] })),
]
const paymentOptions: readonly Option[] = [
  { value: 'all', label: 'Any payment' },
  ...PAYMENT_TYPES.map((type) => ({ value: type, label: paymentTypeLabel(type) })),
]

const FilterSelect = ({ label, value, options, onChange }: {
  readonly label: string
  readonly value: string
  readonly options: readonly Option[]
  readonly onChange: (value: string) => void
}) => (
  <Select value={value} items={options} onValueChange={(next) => next && onChange(next)}>
    <SelectTrigger aria-label={label} className="h-11 w-full md:h-8 md:w-40"><SelectValue /></SelectTrigger>
    <SelectContent>{options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
  </Select>
)

export const ExpensesScreen = () => {
  const period = useExpensesStore((s) => s.period)
  const currency = useExpensesStore((s) => s.currency)
  const category = useExpensesStore((s) => s.category)
  const paymentType = useExpensesStore((s) => s.paymentType)
  const items = useExpensesStore((s) => s.items)
  const status = useExpensesStore((s) => s.status)
  const error = useExpensesStore((s) => s.error)
  const { load, setPeriod, setCurrency, setCategory, setPaymentType, clearFilters } = useExpensesStore.getState()

  useEffect(() => {
    if (useExpensesStore.getState().status === 'idle') void load()
  }, [load])

  const [today] = useState(() => toDateKey(new Date()))
  const [sheet, setSheet] = useState<{ readonly open: boolean; readonly expense: Expense | null }>({ open: false, expense: null })
  const current = isCurrentPeriod(period, today)
  const groups = groupExpensesByDay(items, currency)
  const totals = expenseTotals(items)
  const count = groups.reduce((total, group) => total + group.items.length, 0)
  const filtered = category !== null || paymentType !== null
  const summary = status === 'error'
    ? 'Expenses unavailable'
    : (status === 'idle' || status === 'loading') && items.length === 0
      ? 'Loading expenses…'
      : `${count} ${count === 1 ? 'expense' : 'expenses'}${current ? ` · so far, to ${formatDay(today)}` : ''}`
  const emptyTitle = current ? `Nothing spent this ${period.kind}.` : `Nothing spent in ${formatPeriod(period)}.`

  // The reload reports its own failures on the store (status 'error', never a throw), so
  // a failed list refresh can never present a successful save as a failure.
  const afterSave = async (saved: Expense, edited: boolean) => {
    await load().catch(() => undefined)
    const { from, to } = periodRange(period)
    const message = savedToast(saved, { currency, category, paymentType, from, to, edited })
    toast.success(message.title, message.description ? { description: message.description } : undefined)
  }

  const createExpense = async (input: ExpenseInput) => {
    await afterSave(await expensesApi.createExpense(input), false)
  }

  const updateExpense = async (id: string, patch: ExpensePatch) => {
    await afterSave(await expensesApi.updateExpense(id, patch), true)
  }

  return (
    <div className="mx-auto flex max-w-[90rem] flex-col gap-5 px-4 py-6 md:px-8 md:py-8 [&>*]:min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-4xl font-semibold tracking-tight tabular md:text-5xl">{formatPeriod(period)}</h1>
          <p className="mt-1 text-muted-foreground tabular" aria-live="polite">{summary}</p>
        </div>
        <Button className="max-md:h-11" onClick={() => setSheet({ open: true, expense: null })}><Plus aria-hidden="true" />Add expense</Button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1.5" role="group" aria-label="Period length">
            {(['week', 'month'] as const).map((kind: PeriodKind) => (
              <Button key={kind} variant={period.kind === kind ? 'secondary' : 'outline'} aria-pressed={period.kind === kind} className="max-md:h-11" onClick={() => {
                if (kind !== period.kind) void setPeriod(periodOf(kind, today))
              }}>{kind === 'week' ? 'Week' : 'Month'}</Button>
            ))}
          </div>
          <div className="flex items-center gap-1.5" role="group" aria-label="Change period">
            <Button variant="outline" size="icon" className="max-md:size-11" aria-label={`Previous ${period.kind}`} onClick={() => void setPeriod(shiftPeriod(period, -1))}><ChevronLeft /></Button>
            <Button variant="outline" className="max-md:h-11" disabled={current} onClick={() => void setPeriod(periodOf(period.kind, today))}>This {period.kind}</Button>
            <Button variant="outline" size="icon" className="max-md:size-11" aria-label={`Next ${period.kind}`} disabled={current} onClick={() => void setPeriod(shiftPeriod(period, 1))}><ChevronRight /></Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-md:w-full">
          <div className="min-w-0 flex-1 md:flex-none"><FilterSelect label="Filter by category" value={category ?? 'all'} options={categoryOptions} onChange={(value) => void setCategory(value === 'all' ? null : value as ExpenseCategory)} /></div>
          <div className="min-w-0 flex-1 md:flex-none"><FilterSelect label="Filter by payment type" value={paymentType ?? 'all'} options={paymentOptions} onChange={(value) => void setPaymentType(value === 'all' ? null : value as PaymentType)} /></div>
          {filtered && <Button variant="ghost" className="max-md:h-11" onClick={() => void clearFilters()}>Clear filters</Button>}
        </div>
      </div>

      <div className="grid grid-cols-2 divide-x divide-border overflow-hidden rounded-xl border bg-card" aria-label="Spending totals">
        {CURRENCIES.map((option: Currency) => (
          <button key={option} type="button" aria-pressed={currency === option} aria-label={`Show ${option} expenses`} onClick={() => setCurrency(option)} className="relative flex min-w-0 flex-col gap-2 px-4 py-4 text-left transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:px-6">
            <span className="label-caps text-xs text-muted-foreground">{option} spent</span>
            <span className="font-heading text-4xl font-semibold leading-none tracking-tight tabular">{formatMoney(totals[option], option)}</span>
            {currency === option && <span aria-hidden="true" className="absolute inset-x-4 bottom-0 h-[3px] bg-chart-1 md:inset-x-6" />}
          </button>
        ))}
      </div>

      <ExpenseList status={status} error={error} groups={groups} currency={currency} filtered={filtered} emptyTitle={emptyTitle} onRetry={() => void load()} onClearFilters={() => void clearFilters()} onEdit={(expense) => setSheet({ open: true, expense })} />
      <ExpenseFormSheet open={sheet.open} expense={sheet.expense} currency={currency} today={today} onOpenChange={(open) => setSheet((currentSheet) => ({ ...currentSheet, open }))} onCreate={createExpense} onUpdate={updateExpense} />
    </div>
  )
}
