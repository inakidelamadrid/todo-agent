import { describe, expect, it } from 'vitest'
import { fixtureInbox } from '../fixtures'
import { itemView } from './itemView'
import type { InboxItem } from './types'

const today = '2026-11-28'
const [task, reminder, expense, note, fallback] = fixtureInbox(today)

describe('itemView', () => {
  it.each([
    ['high', 3, 'High confidence'],
    ['medium', 2, 'Medium confidence'],
    ['low', 1, 'Low confidence'],
  ] as const)('confidence %s fills %i dots', (level, dots, text) => {
    expect(itemView({ ...task, confidence: level } as InboxItem, today).confidence).toEqual({ level, dots, text })
  })

  it('tasks and reminders can be accepted; notes and expenses cannot', () => {
    expect(itemView(task, today).canAccept).toBe(true)
    expect(itemView(reminder, today).canAccept).toBe(true)
    expect(itemView(note, today).canAccept).toBe(false)
    expect(itemView(expense, today).canAccept).toBe(false)
  })

  it('expense amount formats cents with currency', () => {
    expect(itemView(expense, today).amount).toEqual({ text: '$600.00', currency: 'MXN' })
    const usd = { ...expense, amountCents: 123456, currency: 'USD' } as InboxItem
    expect(itemView(usd, today).amount).toEqual({ text: '$1,234.56', currency: 'USD' })
  })

  it('task chips: size, energy, context and a calm date', () => {
    expect(itemView(task, today).chips.map((c) => c.text)).toEqual(['S · 15 min', 'Low energy', 'On the phone', 'Planned for Tue'])
  })

  it('reminder shows its date; a task without dates has no date chip', () => {
    expect(itemView(reminder, today).chips).toEqual([{ kind: 'date', text: 'Planned for tomorrow', tone: 'normal' }])
    expect(itemView(fallback, today).chips.some((c) => c.kind === 'date')).toBe(false)
  })

  it('note body is shown, blank bodies are not', () => {
    expect(itemView(note, today).body).toMatch(/scarf/)
    expect(itemView({ ...note, body: '  ' } as InboxItem, today).body).toBeNull()
  })
})
