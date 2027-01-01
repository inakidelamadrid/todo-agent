import type { DateKey } from '@/features/bills/model/types'

export type { DateKey }

/**
 * Week and month periods, pure. Every function works on the `YYYY-MM-DD`
 * parts and does its arithmetic with `Date.UTC`, never `new Date('2026-12-21')`
 * (parsed as UTC midnight, rendered in the local zone) and never the current
 * time: callers pass `today` when it matters.
 */

export type PeriodKind = 'week' | 'month'

/** A week (starts Monday, `start` is its first day) or a month (`start` is the 1st). */
export interface Period {
  readonly kind: PeriodKind
  readonly start: DateKey
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

interface Parts {
  readonly year: number
  /** 1–12. */
  readonly month: number
  readonly day: number
}

const parse = (day: DateKey): Parts => {
  const [year, month, date] = day.split('-').map(Number)
  return { year: year!, month: month!, day: date! }
}

const pad = (n: number): string => String(n).padStart(2, '0')

const format = ({ year, month, day }: Parts): DateKey => `${year}-${pad(month)}-${pad(day)}`

/** Days in a month, leap years included (2024: Feb 29). */
const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** Pure UTC arithmetic on the parts; the local zone never enters. */
const addDays = (day: DateKey, by: number): DateKey => {
  const { year, month, day: dayOfMonth } = parse(day)
  const shifted = new Date(Date.UTC(year, month - 1, dayOfMonth + by))
  return format({ year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() })
}

/** A month start comes from `periodOf`, always on the 1st; shifting moves it whole. */
const addMonths = (monthStart: DateKey, by: number): DateKey => {
  const { year, month } = parse(monthStart)
  const total = (month - 1) + by
  const year2 = year + Math.floor(total / 12)
  const month2 = (((total % 12) + 12) % 12) + 1
  return format({ year: year2, month: month2, day: 1 })
}

/** The period a day falls in. Weeks start on Monday, also for a Sunday. */
export const periodOf = (kind: PeriodKind, day: DateKey): Period => {
  if (kind === 'month') {
    const { year, month } = parse(day)
    return { kind, start: `${year}-${pad(month)}-01` }
  }
  // `(weekday + 6) % 7` maps Mon 0 … Sun 6, so Sunday falls back to Monday.
  const { year, month, day: dayOfMonth } = parse(day)
  const weekday = new Date(Date.UTC(year, month - 1, dayOfMonth)).getUTCDay()
  const mondayOffset = (weekday + 6) % 7
  return { kind, start: addDays(day, -mondayOffset) }
}

/** First and last day of the period, both included. */
export const periodRange = (period: Period): { from: DateKey; to: DateKey } => {
  if (period.kind === 'week') return { from: period.start, to: addDays(period.start, 6) }
  const { year, month } = parse(period.start)
  return { from: period.start, to: format({ year, month, day: daysInMonth(year, month) }) }
}

/** Move by whole weeks or months; month starts stay on the 1st. */
export const shiftPeriod = (period: Period, by: number): Period => ({
  kind: period.kind,
  start: period.kind === 'week' ? addDays(period.start, by * 7) : addMonths(period.start, by),
})

/** True when `today` falls in this same period. */
export const isCurrentPeriod = (period: Period, today: DateKey): boolean =>
  periodOf(period.kind, today).start === period.start

const dayLabel = (key: DateKey, monthNames: readonly string[]): string => {
  const { month, day } = parse(key)
  return `${monthNames[month - 1]} ${day}`
}

/** "Dec 21 – 27, 2026", "Jan 26 – Feb 1, 2026", "Dec 28, 2026 – Jan 3, 2027" or "December 2026". */
export const formatPeriod = (period: Period): string => {
  const { year, month } = parse(period.start)
  if (period.kind === 'month') return `${MONTHS[month - 1]} ${year}`
  const { from, to } = periodRange(period)
  const toParts = parse(to)
  if (toParts.year !== year) return `${dayLabel(from, MONTHS_SHORT)}, ${year} – ${dayLabel(to, MONTHS_SHORT)}, ${toParts.year}`
  if (toParts.month !== month) return `${dayLabel(from, MONTHS_SHORT)} – ${dayLabel(to, MONTHS_SHORT)}, ${year}`
  return `${MONTHS_SHORT[month - 1]} ${parse(from).day} – ${toParts.day}, ${year}`
}
