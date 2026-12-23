import type { Confidence, InboxItem } from './types'

export const AUTO_ACCEPT_THRESHOLD = 0.8

/** Mirrors `_confidence_value` and `is_auto_acceptable` in the backend. */
const CONFIDENCE_VALUE: Readonly<Record<Confidence, number>> = { high: 1, medium: 0.5, low: 0 }

export const isAutoAcceptable = (item: InboxItem, threshold = AUTO_ACCEPT_THRESHOLD): boolean => {
  const confidence = CONFIDENCE_VALUE[item.confidence]
  return (item.type === 'task' || item.type === 'reminder') && confidence > 0 && confidence >= threshold
}

export const autoAcceptableCount = (items: readonly InboxItem[], threshold = AUTO_ACCEPT_THRESHOLD): number =>
  items.filter((item) => isAutoAcceptable(item, threshold)).length
