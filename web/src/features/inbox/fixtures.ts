import type { DateKey, InboxItem } from './model/types'

const addDays = (date: DateKey, n: number): DateKey => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

const base = (id: string, summary: string, confidence: InboxItem['confidence']) => ({
  id,
  dumpId: 'd1',
  summary,
  confidence,
  createdAt: '2026-11-28T10:00:00Z',
})

/** One of each type and confidence, plus the long fallback item a parser failure leaves. */
export const fixtureInbox = (today: DateKey): readonly InboxItem[] => [
  {
    ...base('i1', 'Call the dentist to book a cleaning', 'high'),
    type: 'task',
    size: 'S',
    energy: 'low',
    context: 'phone',
    doDate: addDays(today, 3),
    dueDate: null,
    firstStep: 'Find the clinic’s number',
  },
  { ...base('i2', 'Renew car insurance', 'medium'), type: 'reminder', doDate: addDays(today, 1) },
  { ...base('i3', 'Gym membership', 'high'), type: 'expense', amountCents: 60000, currency: 'MXN' },
  { ...base('i4', 'Gift ideas for mom', 'medium'), type: 'note', body: 'The blue scarf from the market, or a cooking class.' },
  {
    ...base(
      'i5',
      'ok so tomorrow I need to sort out the bank thing and also maybe look at flights for december but not sure about dates and…',
      'low',
    ),
    type: 'task',
    size: 'S',
    energy: 'medium',
    context: 'anywhere',
    doDate: null,
    dueDate: null,
    firstStep: '',
  },
]
