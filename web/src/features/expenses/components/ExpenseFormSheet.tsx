import { useRef, useState } from 'react'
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

interface BodyProps extends Omit<Props, 'open' | 'onOpenChange'> {
  readonly saving: boolean
  readonly onSavingChange: (saving: boolean) => void
  readonly onCancel: () => void
}

const FormBody = ({ expense, currency, today, saving, onSave, onSavingChange, onCancel }: BodyProps) => {
  const [draft, setDraft] = useState(() => toDraft(expense, currency, today))
  const [touched, setTouched] = useState(false)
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
      const input = expense ? patchFromDraft(draft, expense) : fromDraft(draft)
      // Nothing changed: closing is the whole edit, and an empty PATCH is a request the API may refuse.
      if (expense && Object.keys(input).length === 0) return onCancel()
      onSavingChange(true)
      try {
        await onSave(input)
        onSavingChange(false)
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
        onSavingChange(false)
      }
    }}>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        <ExpenseFields draft={draft} errors={errors} expense={expense} today={today} onChange={set} />
      </div>
      <SheetFooter className="border-t">
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1 max-md:h-11" disabled={saving} onClick={onCancel}>Cancel</Button>
          <Button type="submit" className="flex-1 max-md:h-11" disabled={saving}>
            {saving ? 'Saving…' : expense?.billId ? 'Save note' : expense ? 'Save changes' : 'Add expense'}
          </Button>
        </div>
      </SheetFooter>
    </form>
  )
}

export const ExpenseFormSheet = ({ open, expense, currency, today, onOpenChange, onSave }: Props) => {
  const [saving, setSavingState] = useState(false)
  // The sheet must not close while a save is in flight: the ref reads the value synchronously,
  // before the state re-render reaches onOpenChange.
  const savingRef = useRef(false)
  const handleSaving = (saving: boolean) => {
    savingRef.current = saving
    setSavingState(saving)
  }
  const handleOpenChange = (next: boolean) => {
    if (!next && savingRef.current) return
    onOpenChange(next)
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
    <SheetContent className="w-full gap-0 sm:max-w-md">
      <SheetHeader className="border-b">
        <SheetTitle className="font-heading text-2xl font-semibold">{expense?.billId ? expense.description : expense ? `Edit ${expense.description}` : 'Add an expense'}</SheetTitle>
        <SheetDescription>{expense?.billId ? 'A bill you paid' : expense ? 'Changes show up in the list and the graphs.' : 'It counts on the day you spent it.'}</SheetDescription>
      </SheetHeader>
      {open && (
        <FormBody
          key={expense?.id ?? 'new'}
          expense={expense}
          currency={currency}
          today={today}
          saving={saving}
          onSavingChange={handleSaving}
          onSave={onSave}
          onCancel={() => handleOpenChange(false)}
        />
      )}
    </SheetContent>
    </Sheet>
  )
}
