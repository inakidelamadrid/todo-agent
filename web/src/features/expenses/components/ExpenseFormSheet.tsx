import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import type { Currency, DateKey } from '@/features/bills/model/types'
import { isApiError, type ExpensePatch } from '../api/client'
import { fromDraft, patchFromDraft, toDraft, validateExpense, type ExpenseDraft, type ExpenseFormErrors } from '../model/expenseForm'
import type { Expense, ExpenseInput } from '../model/types'
import { ExpenseFields } from './ExpenseFields'

interface Props {
  readonly open: boolean
  readonly expense: Expense | null
  readonly currency: Currency
  readonly today: DateKey
  readonly onOpenChange: (open: boolean) => void
  readonly onSave: (input: ExpenseInput | ExpensePatch) => Promise<void>
}

const SERVER_FIELD: Readonly<Record<string, keyof ExpenseDraft>> = {
  description: 'description', amountCents: 'amount', currency: 'currency', category: 'category',
  paymentType: 'paymentType', spentOn: 'spentOn', note: 'note',
}

const toFormErrors = (errors: Readonly<Record<string, string>>): ExpenseFormErrors =>
  Object.fromEntries(Object.entries(errors).filter(([key]) => key in SERVER_FIELD).map(([key, message]) => [SERVER_FIELD[key], message]))

const FormBody = ({ expense, currency, today, onSave, onCancel }: Omit<Props, 'open' | 'onOpenChange'> & { readonly onCancel: () => void }) => {
  const [draft, setDraft] = useState(() => toDraft(expense, currency, today))
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [serverErrors, setServerErrors] = useState<ExpenseFormErrors>({})
  const errors = { ...serverErrors, ...(touched ? validateExpense(draft, today) : {}) }
  const set = <K extends keyof ExpenseDraft>(key: K, value: ExpenseDraft[K]) => {
    setServerErrors((current) => ({ ...current, [key]: undefined }))
    setDraft((current) => ({ ...current, [key]: value }))
  }

  return (
    <form className="flex min-h-0 flex-1 flex-col" noValidate onSubmit={async (event) => {
      event.preventDefault()
      setTouched(true)
      if (saving || Object.keys(validateExpense(draft, today)).length > 0) return
      setSaving(true)
      try {
        await onSave(expense ? patchFromDraft(draft, expense) : fromDraft(draft))
        onCancel()
      } catch (error) {
        const fields = isApiError(error) ? toFormErrors(error.fieldErrors) : {}
        setServerErrors(fields)
        if (Object.keys(fields).length === 0) {
          const maybeAdded = !expense && isApiError(error) && error.maybeSaved
          toast.error(maybeAdded ? 'The expense may have been added' : expense ? 'Changes didn’t save' : 'Expense wasn’t added', {
            description: maybeAdded ? 'Check your expenses before adding it again.' : isApiError(error) ? error.message : 'Something went wrong. Try again.',
          })
        }
      } finally {
        setSaving(false)
      }
    }}>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        <ExpenseFields draft={draft} errors={errors} expense={expense} today={today} onChange={set} />
      </div>
      <SheetFooter className="border-t">
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1 max-md:h-11" onClick={onCancel}>Cancel</Button>
          <Button type="submit" className="flex-1 max-md:h-11" disabled={saving}>
            {saving ? 'Saving…' : expense?.billId ? 'Save note' : expense ? 'Save changes' : 'Add expense'}
          </Button>
        </div>
      </SheetFooter>
    </form>
  )
}

export const ExpenseFormSheet = ({ open, expense, currency, today, onOpenChange, onSave }: Props) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent className="w-full gap-0 sm:max-w-md">
      <SheetHeader className="border-b">
        <SheetTitle className="font-heading text-2xl font-semibold">{expense?.billId ? expense.description : expense ? `Edit ${expense.description}` : 'Add an expense'}</SheetTitle>
        <SheetDescription>{expense?.billId ? 'A bill you paid' : expense ? 'Changes show up in the list and the graphs.' : 'It counts on the day you spent it.'}</SheetDescription>
      </SheetHeader>
      {open && <FormBody key={expense?.id ?? 'new'} expense={expense} currency={currency} today={today} onSave={onSave} onCancel={() => onOpenChange(false)} />}
    </SheetContent>
  </Sheet>
)
