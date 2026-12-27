import { Button } from '@/components/ui/button'
import { anotherLabel } from '../model/flow'
import type { NowPick } from '../model/types'

export type NowCardView =
  | { readonly kind: 'pick'; readonly pick: NowPick; readonly rerollsLeft: number }
  | { readonly kind: 'break' }
  | { readonly kind: 'nothing-fits' }

interface NowCardProps {
  readonly view: NowCardView
  readonly busy?: boolean
  readonly onStart: () => void
  readonly onAnother: () => void
  readonly onNotToday: () => void
  readonly onAskAgain: () => void
}

const CARD =
  'flex flex-col rounded-xl border bg-card px-5 py-8 md:px-10 md:py-10 animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none'

/** A short line ending at one ringed station: the next stop. */
const NextStation = () => (
  <svg viewBox="0 0 120 24" className="h-6 w-30" aria-hidden="true">
    <path d="M4 5v14M4 12h92" stroke="var(--station)" strokeWidth="5" strokeLinecap="round" fill="none" />
    <circle cx="106" cy="12" r="9" fill="var(--card)" stroke="var(--station)" strokeWidth="4" />
  </svg>
)

const Label = ({ children }: { readonly children: string }) => (
  <p className="label-caps text-xs tracking-[0.08em] text-muted-foreground">{children}</p>
)

const Pause = ({ title, body, busy, onAskAgain }: {
  readonly title: string
  readonly body?: string
  readonly busy: boolean
  readonly onAskAgain: () => void
}) => (
  <section className={`${CARD} items-center gap-4 text-center`}>
    <h2 className="font-heading text-3xl font-semibold text-balance">{title}</h2>
    {body && <p className="max-w-[40ch] text-muted-foreground">{body}</p>}
    <Button variant="outline" className="mt-3 h-12 px-6" disabled={busy} onClick={onAskAgain}>Ask again</Button>
  </section>
)

/** One task, large and alone, or a kind pause. */
export const NowCard = ({ view, busy = false, onStart, onAnother, onNotToday, onAskAgain }: NowCardProps) => {
  if (view.kind === 'break') {
    return <Pause title="That’s three. Maybe a two-minute break first?" busy={busy} onAskAgain={onAskAgain} />
  }
  if (view.kind === 'nothing-fits') {
    return (
      <Pause
        title="Nothing fits right now, and that’s fine."
        body="Two-minute reset: a glass of water, a stretch, three slow breaths."
        busy={busy}
        onAskAgain={onAskAgain}
      />
    )
  }

  const { task, why } = view.pick
  const [another, left] = anotherLabel(view.rerollsLeft).split(' · ')
  return (
    <section key={task.id} className={`${CARD} gap-7`}>
      <NextStation />
      <div className="flex flex-col gap-2">
        <Label>Next</Label>
        <h2 className="font-heading text-4xl font-semibold tracking-tight text-balance wrap-anywhere md:text-5xl">{task.title}</h2>
      </div>
      {task.firstStep && (
        <div className="flex flex-col gap-2">
          <Label>First step</Label>
          <p className="text-lg leading-relaxed wrap-anywhere">{task.firstStep}</p>
        </div>
      )}
      <p className="leading-relaxed text-muted-foreground">{why}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button className="h-12 px-8" disabled={busy} onClick={onStart}>Start</Button>
        <Button variant="outline" className="h-12 px-5" disabled={busy} onClick={onAnother}>
          {another}
          {left && <span className="text-muted-foreground">{left}</span>}
        </Button>
        <Button variant="ghost" className="h-12 px-5 sm:ml-auto" disabled={busy} onClick={onNotToday}>Not today</Button>
      </div>
    </section>
  )
}
