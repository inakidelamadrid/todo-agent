import type { InboxItem } from './types'

/** Pure: the list without that item. */
export const removeItem = (items: readonly InboxItem[], id: string): readonly InboxItem[] => items.filter((i) => i.id !== id)

/** Pure: put an item back at its old position (clamped), replacing any copy with the same id. */
export const restoreItems = (items: readonly InboxItem[], item: InboxItem, index: number): readonly InboxItem[] => {
  const rest = removeItem(items, item.id)
  const at = Math.max(0, Math.min(index, rest.length))
  return [...rest.slice(0, at), item, ...rest.slice(at)]
}
