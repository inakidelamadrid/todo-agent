import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/client'
import { fromDraft, ignoresClose, patchFromDraft, saveFailure, submitPlan, toDraft, toFormErrors, validateExpense } from './expenseForm'
import type { Expense, ExpenseInput } from './types'

const TODAY = '2027-01-21'
const original = (over: Partial<Expense> = {}): Expense => ({
  id: 'e1', description: 'Running shoes', amountCents: 189_900, currency: 'MXN', category: 'shopping',
  paymentType: 'credit', spentOn: '2027-01-18', note: 'January sale', inboxItemId: null, billId: null, billPeriod: null,
  ...over,
})

describe('expense form', () => {
  it('an empty or zero amount is refused', () => {
    const draft = { ...toDraft(null, 'MXN', TODAY), description: 'Coffee' }
    expect(validateExpense(draft, TODAY).amount).toBe('Enter an amount above zero, like 65.00.')
    expect(validateExpense({ ...draft, amount: '0' }, TODAY).amount).toBe('Enter an amount above zero, like 65.00.')
    expect(validateExpense({ ...draft, amount: '65' }, TODAY).amount).toBeUndefined()
  })

  it('a future date is refused', () => {
    const draft = { ...toDraft(null, 'MXN', TODAY), spentOn: '2027-01-22' }
    expect(validateExpense(draft, TODAY).spentOn).toBe('Pick today or an earlier day.')
    expect(validateExpense({ ...draft, spentOn: TODAY }, TODAY).spentOn).toBeUndefined()
  })

  it('length limits refuse 121 characters of description and 201 of note', () => {
    const draft = { ...toDraft(null, 'MXN', TODAY), description: 'Coffee', amount: '10.00' }
    expect(validateExpense({ ...draft, description: 'a'.repeat(121) }, TODAY).description).toBe('Keep the description to 120 characters or fewer.')
    expect(validateExpense({ ...draft, note: 'n'.repeat(201) }, TODAY).note).toBe('Keep the note to 200 characters or fewer.')
    const longest = validateExpense({ ...draft, description: 'a'.repeat(120), note: 'n'.repeat(200) }, TODAY)
    expect(longest.description).toBeUndefined()
    expect(longest.note).toBeUndefined()
  })

  it('"Not set" is sent as null', () => {
    const draft = { ...toDraft(null, 'USD', TODAY), description: 'Coffee', amount: '4.50', paymentType: null }
    expect(fromDraft(draft)).toEqual({
      description: 'Coffee', amountCents: 450, currency: 'USD', category: 'other', paymentType: null, spentOn: TODAY, note: '',
    })
  })

  it('an edit sends only the changed fields', () => {
    const before = original()
    const draft = { ...toDraft(before, 'MXN', TODAY), amount: '2000', note: 'January sale' }
    expect(patchFromDraft(draft, before)).toEqual({ amountCents: 200_000 })
  })

  it('an edit that changes nothing sends an empty patch', () => {
    expect(patchFromDraft(toDraft(original(), 'MXN', TODAY), original())).toEqual({})
  })

  it('a bill-linked expense whose note is unchanged also sends an empty patch', () => {
    const before = original({ billId: 'b1', billPeriod: '2027-01' })
    expect(patchFromDraft(toDraft(before, 'MXN', TODAY), before)).toEqual({})
  })

  it("a bill's expense sends only its note", () => {
    const before = original({ billId: 'b1', billPeriod: '2027-01' })
    const draft = { ...toDraft(before, 'MXN', TODAY), description: 'Changed elsewhere', amount: '1', note: 'Account 1234' }
    expect(patchFromDraft(draft, before)).toEqual({ note: 'Account 1234' })
  })

  it('toDraft and fromDraft round-trip the amount', () => {
    const draft = toDraft(original(), 'MXN', TODAY)
    expect(draft.amount).toBe('1899.00')
    expect(fromDraft(draft).amountCents).toBe(189_900)
  })
})

describe('submitPlan', () => {
  it('a fresh expense saves its full input without an id', () => {
    const draft = { ...toDraft(null, 'USD', TODAY), description: 'Coffee', amount: '4.50', paymentType: 'transfer' as const }
    expect(submitPlan(draft, null)).toEqual({
      action: 'save',
      request: { expenseId: null, input: { description: 'Coffee', amountCents: 450, currency: 'USD', category: 'other', paymentType: 'transfer', spentOn: TODAY, note: '' } as ExpenseInput },
    })
  })

  it('an unchanged edit closes without a request', () => {
    expect(submitPlan(toDraft(original(), 'MXN', TODAY), original())).toEqual({ action: 'close' })
  })

  it('a changed edit saves the patch bound to its id', () => {
    const draft = { ...toDraft(original(), 'MXN', TODAY), amount: '2000' }
    expect(submitPlan(draft, original())).toEqual({ action: 'save', request: { expenseId: 'e1', input: { amountCents: 200_000 } } })
  })

  it('a bill-linked expense saves only a changed note, and closes when it is equal', () => {
    const before = original({ billId: 'b1', billPeriod: '2027-01' })
    expect(submitPlan({ ...toDraft(before, 'MXN', TODAY), note: 'Account 1234' }, before)).toEqual({
      action: 'save',
      request: { expenseId: 'e1', input: { note: 'Account 1234' } },
    })
    expect(submitPlan(toDraft(before, 'MXN', TODAY), before)).toEqual({ action: 'close' })
  })

  it('a close offer is ignored only while saving', () => {
    expect(ignoresClose(false, true)).toBe(true)
    expect(ignoresClose(false, false)).toBe(false)
    expect(ignoresClose(true, true)).toBe(false)
  })
})

describe('server errors', () => {
  it('known 422 keys map to draft fields and unknown keys drop', () => {
    expect(toFormErrors({ amountCents: 'Input should be at least 1', spentOn: 'must not be in the future', unknown: 'x' })).toEqual({
      amount: 'Input should be at least 1',
      spentOn: 'must not be in the future',
    })
  })

  it('a standalone edit shows its field errors and skips the toast', () => {
    expect(saveFailure(new ApiError(422, 'Validation failed', { amountCents: 'Enter a valid amount' }), original())).toEqual({
      fields: { amount: 'Enter a valid amount' },
    })
  })

  it('a bill-linked form still shows its note error inline', () => {
    expect(saveFailure(new ApiError(422, 'Validation failed', { note: 'Keep the note to 200 characters or fewer.' }), original({ billId: 'b1' }))).toEqual({
      fields: { note: 'Keep the note to 200 characters or fewer.' },
    })
  })

  it('a bill-linked form toasts when the 422 names only hidden fields', () => {
    expect(saveFailure(new ApiError(422, 'Validation failed', { description: 'Too long', amountCents: 'Too large' }), original({ billId: 'b1' }))).toEqual({
      fields: {},
      toast: { title: 'Changes didn’t save', description: 'Validation failed' },
    })
  })

  it('a possible double save tells the user to check first', () => {
    expect(saveFailure(new ApiError(422, 'Validation failed', {}, true), null).toast).toEqual({
      title: 'The expense may have been added',
      description: 'Check your expenses before adding it again.',
    })
  })

  it('a save that cannot report fields falls back to plain titles', () => {
    expect(saveFailure(new Error('Failed to fetch'), null).toast).toEqual({ title: 'Expense wasn’t added', description: 'Something went wrong. Try again.' })
    expect(saveFailure(undefined, original()).toast).toEqual({ title: 'Changes didn’t save', description: 'Something went wrong. Try again.' })
  })

  it('hidden-field errors drop while a visible field error keeps the inline path', () => {
    expect(saveFailure(new ApiError(422, 'Validation failed', { note: 'Too long', currency: 'Unknown currency' }), original({ billId: 'b1' }))).toEqual({
      fields: { note: 'Too long' },
    })
  })
})
