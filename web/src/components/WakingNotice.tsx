import { Moon, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

export interface WakingNoticeProps {
  readonly phase: 'waking' | 'gave-up'
  readonly onRetry: () => void
}

const copy = {
  waking: {
    title: 'Waking the server',
    detail: 'It rests when nobody is using it. This takes about a minute.',
  },
  'gave-up': {
    title: 'The server didn’t wake up',
    detail: 'Nothing you just did was sent.',
  },
} as const

export const WakingNotice = ({ phase, onRetry }: WakingNoticeProps) => {
  const gaveUp = phase === 'gave-up'
  const Icon = gaveUp ? TriangleAlert : Moon

  return (
    <section
      role={gaveUp ? 'alert' : 'status'}
      className="fixed top-21 left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start gap-3 rounded-xl bg-popover p-4 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 animate-in fade-in duration-200 motion-reduce:animate-none md:top-4"
    >
      <Icon
        className={gaveUp ? 'mt-0.5 size-5 shrink-0 text-overdue' : 'mt-0.5 size-5 shrink-0 animate-pulse text-muted-foreground [animation-duration:2.5s] motion-reduce:animate-none'}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <h2 className="font-heading text-lg leading-tight font-semibold">{copy[phase].title}</h2>
        <p className="mt-1 leading-relaxed text-muted-foreground">{copy[phase].detail}</p>
        {gaveUp && (
          <Button type="button" variant="outline" onClick={onRetry} className="mt-3 min-h-11 w-full sm:min-h-8 sm:w-auto">
            Try again
          </Button>
        )}
      </div>
    </section>
  )
}
