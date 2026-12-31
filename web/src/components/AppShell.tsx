import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface NavItem {
  readonly href: string
  readonly label: string
  readonly icon: ReactNode
  readonly current: boolean
}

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
  const [scrollEdges, setScrollEdges] = useState<ScrollEdges>({ left: false, right: false })
  const currentHref = items.find((item) => item.current)?.href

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

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="flex items-center gap-6 bg-rail px-4 py-3 text-rail-foreground max-md:pt-[max(0.75rem,env(safe-area-inset-top))] max-md:pr-[max(1rem,env(safe-area-inset-right))] max-md:pl-[max(1rem,env(safe-area-inset-left))] md:sticky md:top-0 md:h-dvh md:flex-col md:items-stretch md:gap-8 md:px-5 md:py-7">
        <div className="flex shrink-0 items-center gap-2.5">
          <BrandMark />
          {/* The mark alone on the narrowest phones, so the nav and the account still fit. */}
          <span className="label-caps text-lg tracking-[0.06em] max-[419px]:sr-only">todo-agent</span>
        </div>
        <nav
          ref={navRef}
          aria-label="Main"
          className={cn(
            'flex min-w-0 flex-1 gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-col md:overflow-visible',
            edgeMask(scrollEdges),
          )}
        >
          {items.map((item) => (
            <a
              ref={item.current ? currentRef : undefined}
              key={item.href}
              href={item.href}
              aria-current={item.current ? 'page' : undefined}
              className={cn(
                'relative flex shrink-0 items-center gap-3 rounded-md px-3 py-2 max-sm:min-h-11 max-sm:min-w-11 max-sm:justify-center text-sm font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring max-md:focus-visible:ring-inset',
                item.current ? 'bg-white/8' : 'text-[#C3CDE8] hover:bg-white/5 hover:text-rail-foreground',
              )}
            >
              {item.icon}
              {/* Icon-only on phones; the scroller keeps every entry reachable. */}
              <span className="max-sm:sr-only">{item.label}</span>
              {item.current && <span className="absolute inset-x-3 -bottom-px hidden h-0.5 rounded bg-line-streaming md:block" />}
            </a>
          ))}
        </nav>
        {actions && <div className="flex shrink-0 max-md:contents md:flex-col">{actions}</div>}
        <div className="hidden flex-col gap-6 md:flex">
          {status}
          <p className="text-xs leading-relaxed text-[#A9B6DA]">
            Saved to your bills API.
          </p>
        </div>
        {account}
      </aside>
      <main id="bills" className="min-w-0 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
        {children}
      </main>
    </div>
  )
}
