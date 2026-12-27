import type { Energy } from '@/features/tasks/model/types'
import type { Minutes, NowRequest } from './types'

/** What the two questions hold; null means unanswered. */
export type NowAnswer = Pick<NowRequest, 'energy' | 'availableMinutes'>

export const ENERGY_OPTIONS: readonly { value: Energy; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
]

export const TIME_OPTIONS: readonly { value: Minutes; label: string }[] = [
  { value: 5, label: '5 min' },
  { value: 15, label: '15' },
  { value: 30, label: '30' },
  { value: 60, label: '60+' },
]

export const EMPTY_ANSWER: NowAnswer = { energy: null, availableMinutes: null }

const known = <T>(options: readonly { value: T }[], raw: unknown): T | null =>
  options.find((option) => option.value === raw)?.value ?? null

/** Never throws: missing, broken or unknown input is just unanswered. */
export const parseAnswer = (raw: string | null): NowAnswer => {
  try {
    const data = JSON.parse(raw ?? 'null') as Record<string, unknown> | null
    return {
      energy: known(ENERGY_OPTIONS, data?.energy),
      availableMinutes: known(TIME_OPTIONS, data?.availableMinutes),
    }
  } catch {
    return EMPTY_ANSWER
  }
}

export const serializeAnswer = (answer: NowAnswer): string => JSON.stringify(answer)

/** Pick an option; picking the chosen one again clears it. */
export const toggle = <F extends keyof NowAnswer>(value: NowAnswer, field: F, option: NowAnswer[F]): NowAnswer => ({
  ...value,
  [field]: value[field] === option ? null : option,
})
