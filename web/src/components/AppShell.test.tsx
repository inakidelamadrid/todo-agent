import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AppShell, type NavItem } from './AppShell'

const items: readonly NavItem[] = ['Bills', 'Inbox', 'Tasks', 'What now?', 'Playground'].map((label, index) => ({
  href: `#${label.toLowerCase()}`,
  label,
  icon: <span aria-hidden="true" />,
  current: index === 4,
}))

describe('AppShell', () => {
  it('keeps every phone nav item inside a horizontal scroller', () => {
    const html = renderToStaticMarkup(<AppShell items={items}>Content</AppShell>)
    const nav = html.match(/<nav\b[^>]*>/)?.[0]

    expect(nav).toContain('min-w-0')
    expect(nav).toContain('flex-1')
    expect(nav).toContain('overflow-x-auto')

    const links = html.match(/<a\b[^>]*>/g) ?? []
    expect(links).toHaveLength(items.length)
    for (const link of links) expect(link).toContain('shrink-0')
  })
})
