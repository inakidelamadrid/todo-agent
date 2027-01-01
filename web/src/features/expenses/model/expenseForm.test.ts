import { describe, expect, it } from 'vitest'
import { fromDraft, patchFromDraft, toDraft, validateExpense } from './expenseForm'
import type { Expense } from './types'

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
})
