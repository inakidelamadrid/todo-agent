import { describe, expect, it } from 'vitest'
import { fixtureInbox } from '../fixtures'
import { removeItem, restoreItems } from './transitions'

const items = fixtureInbox('2026-11-28')

describe('inbox transitions', () => {
  it('removeItem and restoreItems are pure', () => {
    const removed = removeItem(items, items[2].id)
    expect(removed.map((i) => i.id)).toEqual(['i1', 'i2', 'i4', 'i5'])
    expect(items).toHaveLength(5)
    expect(restoreItems(removed, items[2], 2)).toEqual(items)
    expect(removed).toHaveLength(4)
  })

  it('restoreItems clamps the index and never duplicates', () => {
    expect(restoreItems([], items[0], 3)).toEqual([items[0]])
    expect(restoreItems(items, items[0], 0)).toEqual(items)
  })
})
