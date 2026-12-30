import { isApiError } from '@/lib/api'
import type { InboxItem } from './types'

/** Matches `RAW_TEXT_MAX` in `api/app/inbox/schemas.py`. */
export const RAW_TEXT_MAX = 4000
const COUNTER_FROM = 3500

const count = new Intl.NumberFormat('en-US')

/** Pure: there is something to save once whitespace is ignored. */
export const canSubmit = (value: string): boolean => value.trim().length > 0 && value.length <= RAW_TEXT_MAX

/** Pure: `3,812 / 4,000` once the text gets long, else `null`. */
export const counterText = (value: string): string | null =>
  value.length > COUNTER_FROM ? `${count.format(value.length)} / ${count.format(RAW_TEXT_MAX)}` : null

/** Pure: ⌘↵ or Ctrl+↵ saves; a bare Enter is a newline. */
export const isSubmitKey = (e: { readonly key: string; readonly metaKey: boolean; readonly ctrlKey: boolean }): boolean =>
  e.key === 'Enter' && (e.metaKey || e.ctrlKey)

/** Pure: the modifier to show in the hint, from `navigator.platform`. */
export const submitModifier = (platform: string): string => (/Mac|iPhone|iPad/.test(platform) ? '⌘' : 'Ctrl')

/** Pure: the fallback a failed or missing parser leaves is exactly one low-confidence task. */
export const isFallback = (items: readonly InboxItem[]): boolean =>
  items.length === 1 && items[0].type === 'task' && items[0].confidence === 'low'

/** Pure: calm toast copy for what a dump became. */
export const toastFor = (items: readonly InboxItem[]): string =>
  isFallback(items) ? 'Saved to your inbox as is.' : `In your inbox · ${items.length} ${items.length === 1 ? 'item' : 'items'}`

/** Pure: what to show under the field when saving fails; the text is always kept. */
export const quickAddError = (e: unknown): string => {
  if (isApiError(e) && e.maybeSaved) return 'This may have been saved. Check your inbox before sending it again.'
  const status = isApiError(e) ? e.status : 0
  if (status === 0 || status >= 500) return 'Couldn’t reach your inbox. Your text is still here; try again.'
  if (isApiError(e) && e.fieldErrors.rawText) return e.fieldErrors.rawText
  return isApiError(e) ? e.message : 'Couldn’t save that. Your text is still here; try again.'
}
