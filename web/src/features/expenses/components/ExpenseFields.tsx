import type { ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { formatMoney } from '@/features/bills/model/schedule'
import { CURRENCIES, type Currency, type DateKey } from '@/features/bills/model/types'
import { PAYMENT_TYPES, paymentTypeLabel, type PaymentType } from '@/lib/paymentType'
import type { ExpenseDraft, ExpenseFormErrors } from '../model/expenseForm'
import { formatExpenseDay } from '../model/list'
import { CATEGORIES, CATEGORY_LABEL, type Expense, type ExpenseCategory } from '../model/types'

type Change = <K extends keyof ExpenseDraft>(key: K, value: ExpenseDraft[K]) => void
interface Props {
  readonly draft: ExpenseDraft
  readonly errors: ExpenseFormErrors
  readonly expense: Expense | null
  readonly today: DateKey
  readonly onChange: Change
}

const Field = ({ id, label, error, children }: { readonly id: string; readonly label: string; readonly error?: string; readonly children: ReactNode }) => (
  <div className="flex flex-col gap-1.5">
    <Label htmlFor={id}>{label}</Label>
    {children}
    {error && <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{error}</p>}
  </div>
)

const Choice = ({ id, label, value, options, error, onChange }: {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly options: readonly { readonly value: string; readonly label: string }[]
  readonly error?: string
  readonly onChange: (value: string) => void
}) => (
  <Field id={id} label={label} error={error}>
    <Select value={value} items={options} onValueChange={(next) => next && onChange(next)}>
      <SelectTrigger id={id} className="h-11 w-full md:h-8" aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}><SelectValue /></SelectTrigger>
      <SelectContent>{options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
    </Select>
  </Field>
)

const Note = ({ draft, errors, onChange }: Pick<Props, 'draft' | 'errors' | 'onChange'>) => (
  <Field id="expense-note" label="Note (optional)" error={errors.note}>
    <Input id="expense-note" className="h-11 md:h-8" value={draft.note} onChange={(event) => onChange('note', event.target.value)} placeholder="e.g. Paid for two" aria-invalid={Boolean(errors.note)} aria-describedby={errors.note ? 'expense-note-error' : undefined} />
  </Field>
)

const BillFields = ({ expense, draft, errors, onChange }: Pick<Props, 'draft' | 'errors' | 'onChange'> & { readonly expense: Expense }) => (
  <>
    <p className="rounded-lg border p-3 text-sm leading-relaxed text-muted-foreground">
      This comes from a bill. Change or undo the payment in <a href="#bills" className="rounded-sm text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Bills</a>.
    </p>
    <dl className="flex flex-col gap-3 text-sm">
      {[
        ['Amount', `${expense.currency} ${formatMoney(expense.amountCents, expense.currency)}`],
        ['Category', CATEGORY_LABEL[expense.category]],
        ['Paid with', paymentTypeLabel(expense.paymentType)],
        ['Date', formatExpenseDay(expense.spentOn)],
      ].map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-medium tabular">{value}</dd></div>)}
    </dl>
    <Note draft={draft} errors={errors} onChange={onChange} />
  </>
)

export const ExpenseFields = ({ draft, errors, expense, today, onChange }: Props) => {
  if (expense?.billId) return <BillFields expense={expense} draft={draft} errors={errors} onChange={onChange} />
  const invalid = (key: keyof ExpenseFormErrors) => ({ 'aria-invalid': Boolean(errors[key]), 'aria-describedby': errors[key] ? `expense-${key}-error` : undefined })
  return (
    <>
      <Field id="expense-description" label="Description" error={errors.description}>
        <Input id="expense-description" className="h-11 md:h-8" value={draft.description} onChange={(event) => onChange('description', event.target.value)} placeholder="e.g. Coffee" autoFocus={!expense} {...invalid('description')} />
      </Field>
      <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
        <Choice id="expense-currency" label="Currency" value={draft.currency} options={CURRENCIES.map((value) => ({ value, label: value }))} error={errors.currency} onChange={(value) => onChange('currency', value as Currency)} />
        <Field id="expense-amount" label="Amount" error={errors.amount}>
          <Input id="expense-amount" className="h-11 tabular md:h-8" inputMode="decimal" value={draft.amount} onChange={(event) => onChange('amount', event.target.value)} placeholder="e.g. 65.00" {...invalid('amount')} />
        </Field>
      </div>
      <Choice id="expense-category" label="Category" value={draft.category} options={CATEGORIES.map((value) => ({ value, label: CATEGORY_LABEL[value] }))} error={errors.category} onChange={(value) => onChange('category', value as ExpenseCategory)} />
      <div className="grid grid-cols-2 gap-3">
        <Choice id="expense-paymentType" label="Paid with" value={draft.paymentType ?? 'not-set'} options={[{ value: 'not-set', label: 'Not set' }, ...PAYMENT_TYPES.map((value) => ({ value, label: paymentTypeLabel(value) }))]} error={errors.paymentType} onChange={(value) => onChange('paymentType', value === 'not-set' ? null : value as PaymentType)} />
        <Field id="expense-spentOn" label="Date" error={errors.spentOn}>
          <Input id="expense-spentOn" className="h-11 tabular md:h-8" type="date" max={today} value={draft.spentOn} onChange={(event) => onChange('spentOn', event.target.value)} {...invalid('spentOn')} />
        </Field>
      </div>
      <Note draft={draft} errors={errors} onChange={onChange} />
    </>
  )
}
