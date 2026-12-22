import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import type { TaskInput } from '@/features/tasks/api/client'
import { CONTEXT_LABEL } from '@/features/tasks/model/taskRow'
import { SIZE_LABEL } from '@/features/tasks/model/tasks'
import type { Energy, TaskContext, TaskSize } from '@/features/tasks/model/types'
import { isApiError } from '../api/client'
import { formFromItem, toEdits, validate, type EditableItem, type EditForm, type FieldErrors } from '../model/editForm'

interface Props {
  readonly open: boolean
  readonly item: EditableItem | null
  readonly onOpenChange: (open: boolean) => void
  readonly onSave: (edits: Partial<TaskInput>) => Promise<void>
}

const SERVER_FIELD: Readonly<Record<string, keyof EditForm>> = {
  title: 'title', size: 'size', energy: 'energy', context: 'context', doDate: 'plannedFor', dueDate: 'due', firstStep: 'firstStep',
}
const ENERGY_LABEL: Readonly<Record<Energy, string>> = { low: 'Low energy', medium: 'Some energy', high: 'High energy' }

const desktopQuery = () => window.matchMedia('(min-width: 640px)')
const subscribeDesktop = (onChange: () => void) => {
  const query = desktopQuery()
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const serverErrors = (errors: Readonly<Record<string, string>>): FieldErrors =>
  Object.fromEntries(Object.entries(errors).filter(([key]) => key in SERVER_FIELD).map(([key, message]) => [SERVER_FIELD[key], message]))

const Field = ({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1.5">
    <Label htmlFor={id}>{label}</Label>
    {children}
    {error && <p id={`${id}-error`} className="text-sm text-destructive">{error}</p>}
  </div>
)

const Choice = ({ id, label, value, options, error, onChange }: {
  id: string; label: string; value: string; options: readonly (readonly [string, string])[]; error?: string; onChange: (value: string) => void
}) => (
  <Field id={id} label={label} error={error}>
    <Select value={value} onValueChange={(next) => next && onChange(next)} items={options.map(([value, label]) => ({ value, label }))}>
      <SelectTrigger id={id} className="h-11 w-full md:h-8" aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>{options.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
    </Select>
  </Field>
)

const FormBody = ({ item, onSave, onCancel }: { item: EditableItem; onSave: Props['onSave']; onCancel: () => void }) => {
  const [form, setForm] = useState<EditForm>(() => formFromItem(item))
  const [touched, setTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [fromServer, setFromServer] = useState<FieldErrors>({})
  const errors = { ...fromServer, ...(touched ? validate(form) : {}) }
  const set = <K extends keyof EditForm>(key: K, value: EditForm[K]) => {
    setFromServer((current) => ({ ...current, [key]: undefined }))
    setForm((current) => ({ ...current, [key]: value }))
  }
  const invalid = (key: keyof EditForm) => ({
    'aria-invalid': Boolean(errors[key]), 'aria-describedby': errors[key] ? `edit-${key}-error` : undefined,
  })

  return (
    <form className="flex min-h-0 flex-1 flex-col" noValidate onSubmit={async (event) => {
      event.preventDefault()
      setTouched(true)
      if (saving || Object.keys(validate(form)).length > 0) return
      setSaving(true)
      try {
        await onSave(toEdits(form, item))
        onCancel()
      } catch (error) {
        const fields = isApiError(error) ? serverErrors(error.fieldErrors) : {}
        setFromServer(fields)
        if (Object.keys(fields).length === 0) {
          toast.error('Couldn’t accept that. It’s back in your inbox.', {
            description: isApiError(error) ? error.message : 'Something went wrong. Try again.',
          })
        }
      } finally {
        setSaving(false)
      }
    }}>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
        <Field id="edit-title" label="Title" error={errors.title}>
          <Input id="edit-title" className="h-11 md:h-8" value={form.title} onChange={(e) => set('title', e.target.value)} autoFocus {...invalid('title')} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Choice id="edit-size" label="Size" value={form.size} options={Object.entries(SIZE_LABEL)} error={errors.size} onChange={(v) => set('size', v as TaskSize)} />
          <Choice id="edit-energy" label="Energy" value={form.energy} options={Object.entries(ENERGY_LABEL)} error={errors.energy} onChange={(v) => set('energy', v as Energy)} />
        </div>
        <Choice id="edit-context" label="Context" value={form.context} options={Object.entries(CONTEXT_LABEL)} error={errors.context} onChange={(v) => set('context', v as TaskContext)} />
        <div className="grid grid-cols-2 gap-3">
          <Field id="edit-plannedFor" label="Planned for" error={errors.plannedFor}>
            <Input id="edit-plannedFor" type="date" className="h-11 tabular md:h-8" value={form.plannedFor} onChange={(e) => set('plannedFor', e.target.value)} {...invalid('plannedFor')} />
          </Field>
          <Field id="edit-due" label="Due" error={errors.due}>
            <Input id="edit-due" type="date" className="h-11 tabular md:h-8" value={form.due} onChange={(e) => set('due', e.target.value)} {...invalid('due')} />
          </Field>
        </div>
        <Field id="edit-firstStep" label="First step (optional)" error={errors.firstStep}>
          <Textarea id="edit-firstStep" className="min-h-20" value={form.firstStep} onChange={(e) => set('firstStep', e.target.value)} {...invalid('firstStep')} />
        </Field>
      </div>
      <SheetFooter className="border-t">
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1 max-md:h-11" onClick={onCancel}>Cancel</Button>
          <Button type="submit" className="flex-1 max-md:h-11" disabled={saving}>{saving ? 'Accepting…' : 'Accept with changes'}</Button>
        </div>
      </SheetFooter>
    </form>
  )
}

export const EditItemSheet = ({ open, item, onOpenChange, onSave }: Props) => {
  const desktop = useSyncExternalStore(subscribeDesktop, () => desktopQuery().matches, () => false)
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={desktop ? 'right' : 'bottom'} className="max-h-[92dvh] w-full gap-0 sm:max-h-none sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle className="font-heading text-2xl font-semibold">Edit before accepting</SheetTitle>
          <SheetDescription>Fix the parsed details before this becomes a task.</SheetDescription>
        </SheetHeader>
        {open && item && <FormBody key={item.id} item={item} onSave={onSave} onCancel={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  )
}
