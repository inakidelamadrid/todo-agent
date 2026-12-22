import type { SnoozeOption } from '../api/client'
import type { DateKey } from './types'

export type QuickOption = Exclude<SnoozeOption, 'date'>

export const QUICK_OPTIONS: readonly QuickOption[] = ['later-today', 'tomorrow', 'next-week']
export const SNOOZE_LABEL: Readonly<Record<QuickOption, string>> = { 'later-today': 'Later today', tomorrow: 'Tomorrow', 'next-week': 'Next week' }
const TIME_ZONE = 'America/Mexico_City'
const timeFormatter = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit', hourCycle: 'h23' })
const dateFormatter = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

export const optionTime = (option: QuickOption, now: Date): string =>
  option === 'later-today' ? timeFormatter.format(new Date(now.getTime() + 3 * 60 * 60 * 1000)).replace(/^0/, '') : '8:00'

/** Pure display hint; the backend remains the source of truth for the actual deadline. */
export const optionHint = (option: QuickOption, now: Date): string => `${SNOOZE_LABEL[option]} · ${optionTime(option, now)}`

/** Tomorrow's calendar date in Mexico City, independent of the browser's timezone. */
export const tomorrowKey = (now: Date): DateKey => {
  const parts = Object.fromEntries(dateFormatter.formatToParts(now).map((part) => [part.type, part.value]))
  const [year, month, day] = `${parts.year}-${parts.month}-${parts.day}`.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10)
}
