import { Menu } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { groupNav, type NavGroup, type NavItem } from '@/lib/screen'
import { cn } from '@/lib/utils'

export type { NavItem } from '@/lib/screen'

export const BrandMark = () => (
  <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
    <path d="M2 10h11l6 6h11" stroke="var(--line-streaming)" strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M2 16h28" stroke="var(--line-telecom)" strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M2 22h11l6-6" stroke="var(--line-utilities)" strokeWidth="3" fill="none" strokeLinecap="round" />
    <circle cx="16" cy="16" r="5.5" fill="var(--rail)" stroke="var(--rail-foreground)" strokeWidth="2.5" />
  </svg>
)

type ScrollEdges = { readonly left: boolean; readonly right: boolean }

const edgeMask = ({ left, right }: ScrollEdges) => {
  if (left && right) return 'max-md:[mask-image:linear-gradient(to_right,transparent,#000_0.75rem,#000_calc(100%-0.75rem),transparent)]'
  if (left) return 'max-md:[mask-image:linear-gradient(to_right,transparent,#000_0.75rem)]'
  if (right) return 'max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-0.75rem),transparent)]'
}

const NavLink = ({ item, menu = false, currentRef, onSelect }: {
  readonly item: NavItem
  readonly menu?: boolean
  readonly currentRef?: RefObject<HTMLAnchorElement | null>
  readonly onSelect?: () => void
}) => (
  <a
    ref={item.current ? currentRef : undefined}
    href={item.href}
    aria-current={item.current ? 'page' : undefined}
    onClick={onSelect}
    className={cn(
      'relative flex shrink-0 items-center gap-3 rounded-md py-2 text-sm font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11 max-md:min-w-11 max-md:focus-visible:ring-inset',
      menu
        // Menu rows are flush left: nav padding 12px + heading padding 12px, then 8px past the heading's start.
        ? 'min-h-11 w-full justify-start pr-3 pl-5'
        : 'px-3 max-md:justify-center',
      item.current ? 'bg-white/8' : 'text-[#C3CDE8] hover:bg-white/5 hover:text-rail-foreground',
    )}
  >
    {item.icon}
    <span className={menu ? undefined : 'max-md:sr-only'}>{item.label}</span>
    {item.current && <span className="absolute inset-x-3 -bottom-px hidden h-0.5 rounded bg-line-streaming md:block" />}
  </a>
)

export const PhoneMenu = ({ groups, account, onSelect }: {
  readonly groups: readonly NavGroup[]
  readonly account?: ReactNode
  readonly onSelect?: () => void
}) => (
  <>
    <nav aria-label="All screens" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
      <div className="flex flex-col gap-4">
        {groups.map((group) => (
          <div key={group.id} className="flex flex-col gap-1">
            <h2 className="label-caps px-3 pb-1 text-xs text-[#A9B6DA]">{group.label}</h2>
            {group.items.map((item) => <NavLink key={item.href} item={item} menu onSelect={onSelect} />)}
          </div>
        ))}
      </div>
    </nav>
    {account && (
      <SheetFooter className="border-t border-white/15 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {account}
      </SheetFooter>
    )}
  </>
)

export const AppShell = ({
  children,
  items,
  status,
  actions,
  account,
}: {
  readonly children: ReactNode
  readonly items: readonly NavItem[]
  readonly status?: ReactNode
  /** Global actions under the nav, such as Quick add. */
  readonly actions?: ReactNode
  readonly account?: ReactNode
}) => {
  const navRef = useRef<HTMLElement>(null)
  const currentRef = useRef<HTMLAnchorElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const [scrollEdges, setScrollEdges] = useState<ScrollEdges>({ left: false, right: false })
  const [menuOpen, setMenuOpen] = useState(false)
  const currentHref = items.find((item) => item.current)?.href
  const groups = groupNav(items)

  useEffect(() => {
    const nav = navRef.current
    if (!nav) return

    const updateEdges = () => {
      const next = {
        left: nav.scrollLeft > 1,
        right: nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 1,
      }
      setScrollEdges((previous) =>
        previous.left === next.left && previous.right === next.right ? previous : next,
      )
    }

    currentRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
    updateEdges()
    const observer = new ResizeObserver(updateEdges)
    observer.observe(nav)
    nav.addEventListener('scroll', updateEdges, { passive: true })
    return () => {
      observer.disconnect()
      nav.removeEventListener('scroll', updateEdges)
    }
  }, [currentHref, items.length])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)')
    const closeOnDesktop = () => { if (desktop.matches) setMenuOpen(false) }
    const closeOnBack = () => setMenuOpen(false)
    desktop.addEventListener('change', closeOnDesktop)
    window.addEventListener('popstate', closeOnBack)
    return () => {
      desktop.removeEventListener('change', closeOnDesktop)
      window.removeEventListener('popstate', closeOnBack)
    }
  }, [])

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="flex items-center gap-6 bg-rail px-4 py-3 text-rail-foreground max-md:pt-[max(0.75rem,env(safe-area-inset-top))] max-md:pr-[max(1rem,env(safe-area-inset-right))] max-md:pl-[max(1rem,env(safe-area-inset-left))] md:sticky md:top-0 md:h-dvh md:flex-col md:items-stretch md:gap-8 md:px-5 md:py-7">
        <div className="flex shrink-0 items-center gap-2.5">
          <BrandMark />
          <span className="label-caps text-lg tracking-[0.06em] max-md:sr-only">todo-agent</span>
        </div>
        <nav
          ref={navRef}
          aria-label="Main"
          className={cn(
            'flex min-w-0 flex-1 gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-col md:gap-5 md:overflow-visible',
            edgeMask(scrollEdges),
          )}
        >
          {groups.map((group) => (
            <div key={group.id} className="flex gap-1 max-md:contents md:flex-col">
              <h2 className="label-caps hidden px-3 pb-1 text-xs text-[#A9B6DA] md:block">{group.label}</h2>
              {group.items.map((item) => <NavLink key={item.href} item={item} currentRef={currentRef} />)}
            </div>
          ))}
        </nav>
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger
            ref={menuButtonRef}
            aria-label="Open navigation menu"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-white/25 px-3 font-heading text-sm font-semibold uppercase tracking-[0.06em] text-rail-foreground outline-none transition-colors hover:border-white/60 hover:bg-white/8 focus-visible:border-[#6E95FF] focus-visible:ring-3 focus-visible:ring-[#6E95FF]/50 active:translate-y-px md:hidden"
          >
            <Menu className="size-4" aria-hidden="true" />
            Menu
          </SheetTrigger>
          <SheetContent
            side="top"
            finalFocus={menuButtonRef}
            className="max-h-[calc(100dvh-3.5rem-max(0rem,env(safe-area-inset-top)-0.75rem))] w-full gap-0 overflow-hidden border-white/15 bg-rail text-rail-foreground data-[side=top]:top-[calc(3.5rem+max(0rem,env(safe-area-inset-top)-0.75rem))] md:hidden"
          >
            <SheetHeader className="border-b border-white/15 px-4 py-3">
              <SheetTitle className="label-caps text-base text-rail-foreground">Navigation</SheetTitle>
            </SheetHeader>
            <PhoneMenu groups={groups} account={account} onSelect={() => setMenuOpen(false)} />
          </SheetContent>
        </Sheet>
        {actions && <div className="flex shrink-0 max-md:contents md:flex-col">{actions}</div>}
        <div className="hidden flex-col gap-6 md:flex">
          {status}
          <p className="text-xs leading-relaxed text-[#A9B6DA]">
            Saved to your bills API.
          </p>
        </div>
        {account && <div className="hidden md:block">{account}</div>}
      </aside>
      <main id="bills" className="min-w-0 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
        {children}
      </main>
    </div>
  )
}
