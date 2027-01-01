import { describe, expect, it } from 'vitest'
import { PAYMENT_TYPES, paymentTypeLabel } from './paymentType'

describe('paymentTypeLabel', () => {
  it('labels every type, and "Not set" when unknown', () => {
    expect(PAYMENT_TYPES).toEqual(['credit', 'debit', 'cash', 'transfer', 'other'])
    expect(paymentTypeLabel('credit')).toBe('Credit')
    expect(paymentTypeLabel('debit')).toBe('Debit')
    expect(paymentTypeLabel('cash')).toBe('Cash')
    expect(paymentTypeLabel('transfer')).toBe('Transfer')
    expect(paymentTypeLabel('other')).toBe('Other')
    expect(paymentTypeLabel(null)).toBe('Not set')
  })
})
