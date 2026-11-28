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
