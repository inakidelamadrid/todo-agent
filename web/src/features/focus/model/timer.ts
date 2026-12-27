/** Time maths for a focus session. Always derived from `startedAt` and `now`, never counted down. */

export const LENGTH_OPTIONS = [
  { value: 10, label: '10 min' },
  { value: 25, label: '25' },
  { value: 45, label: '45' },
] as const

export const DEFAULT_MINUTES = 25

/** A remembered length, or the default when it isn't one of the chips. */
export const parseLength = (raw: string | null): number =>
  LENGTH_OPTIONS.find((option) => String(option.value) === raw)?.value ?? DEFAULT_MINUTES

const MINUTE = 60_000
const WARNING_MS = 5 * MINUTE

export const remainingMs = (startedAt: number, plannedMinutes: number, now: number): number =>
  Math.max(0, startedAt + plannedMinutes * MINUTE - now)

/** Rounds up, so "0:00" only shows once the time is really over. */
export const formatClock = (ms: number): string => {
  const seconds = Math.ceil(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export const progress = (startedAt: number, plannedMinutes: number, now: number): number =>
  1 - remainingMs(startedAt, plannedMinutes, now) / (plannedMinutes * MINUTE)

/** `now` rounded down to the last whole minute of the session, for the reduced-motion line. */
export const lastWholeMinute = (startedAt: number, now: number): number =>
  startedAt + Math.floor((now - startedAt) / MINUTE) * MINUTE

/** What screen readers hear. It only changes twice, so it is only read twice. */
export const announcement = (ms: number, plannedMinutes: number): string => {
  if (ms === 0) return 'Time is up.'
  return ms <= WARNING_MS && plannedMinutes * MINUTE > WARNING_MS ? '5 minutes left.' : ''
}
