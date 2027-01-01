import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { groupNav, type ScreenDef, visibleNav } from '@/lib/screen'
import { AppShell, PhoneMenu, type NavItem } from './AppShell'

const items: readonly NavItem[] = ['Bills', 'Inbox', 'Tasks', 'What now?', 'Playground'].map((label, index) => ({
  href: `#${label.toLowerCase()}`,
  label,
  icon: <span aria-hidden="true" />,
  current: index === 4,
  group: label === 'Bills' ? 'money' : label === 'Playground' ? 'other' : 'plan',
}))

const defs: readonly ScreenDef[] = items.map((item) => ({
  id: item.href.slice(1),
  label: item.label,
  icon: item.icon,
  group: item.group,
  adminOnly: item.group === 'other',
  render: () => null,
}))

describe('AppShell', () => {
  it('keeps every phone nav item inside a horizontal scroller and the menu button outside it', () => {
    const html = renderToStaticMarkup(<AppShell items={items}>Content</AppShell>)
    const nav = html.match(/<nav\b[^>]*>/)?.[0]
    const menuButton = html.match(/<button\b(?=[^>]*aria-label="Open navigation menu")[^>]*>/)?.[0]

    expect(nav).toContain('min-w-0')
    expect(nav).toContain('flex-1')
    expect(nav).toContain('overflow-x-auto')
    expect(menuButton).toContain('h-11')
    expect(menuButton).toContain('shrink-0')
    expect(html.indexOf(menuButton!)).toBeGreaterThan(html.indexOf('</nav>'))

    const links = html.match(/<a\b[^>]*>/g) ?? []
    expect(links).toHaveLength(items.length)
    for (const link of links) expect(link).toContain('shrink-0')
  })

  it.each([
    ['admins', true, 5],
    ['non-admins', false, 4],
  ])('the menu lists every visibleNav item for %s', (_, isAdmin, count) => {
    const visible = visibleNav(defs, { isAdmin, isDev: false }, isAdmin ? 'playground' : 'bills')
    const html = renderToStaticMarkup(<PhoneMenu groups={groupNav(visible)} />)

    expect(html.match(/<a\b/g)).toHaveLength(count)
    for (const item of visible) expect(html).toContain(`href="${item.href}"`)
    const rows = [...html.matchAll(/<a\b[^>]*class="([^"]+)"/g)].map((match) => match[1])
    expect(rows).toHaveLength(count)
    for (const row of rows) {
      expect(row).toContain('justify-start')
      expect(row).toContain('pl-5')
      expect(row).not.toContain('justify-center')
    }
    expect(html).toContain('Money')
    expect(html).toContain('Plan')
    expect(html.includes('Other')).toBe(isAdmin)
    expect(html).toContain('aria-current="page"')
  })
})
