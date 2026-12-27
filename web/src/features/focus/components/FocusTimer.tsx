import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Task } from '@/features/tasks/model/types'
import { cn } from '@/lib/utils'
import { announcement, formatClock, lastWholeMinute, progress, remainingMs } from '../model/timer'

interface FocusTimerProps {
  readonly task: Task
  readonly plannedMinutes: number
  readonly startedAt: number
  readonly now: number
  readonly onDone: () => void
  readonly onMoreTime: () => void
  readonly onStuck: () => void
  readonly onStop: () => void
  readonly busy?: boolean
}

const Label = ({ children }: { readonly children: string }) => (
  <p className="label-caps text-xs tracking-[0.08em] text-muted-foreground">{children}</p>
)

/** A line filling toward one ringed station. */
const Line = ({ done, className }: { readonly done: number; readonly className: string }) => (
  <div className={cn('items-center', className)} aria-hidden="true">
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-station transition-[width] duration-1000 ease-linear motion-reduce:transition-none" style={{ width: `${done * 100}%` }} />
    </div>
    <span className={cn('-ml-0.5 size-5 shrink-0 rounded-full border-4 border-station', done >= 1 ? 'bg-station' : 'bg-card')} />
  </div>
)

/** One task and its first step while the time runs, then three calm ways to end. */
export const FocusTimer = ({ task, plannedMinutes, startedAt, now, onDone, onMoreTime, onStuck, onStop, busy = false }: FocusTimerProps) => {
  // Keyed on `startedAt`, so a new session never starts out finished.
  const [endedEarly, setEndedEarly] = useState<number>()
  const left = remainingMs(startedAt, plannedMinutes, now)
  const finished = left === 0 || endedEarly === startedAt
  const clock = formatClock(left)

  useEffect(() => {
    if (finished) return
    const previous = document.title
    document.title = `${clock} · Focus`
    return () => {
      document.title = previous
    }
  }, [clock, finished])

  return (
    <section className="flex flex-col gap-7 rounded-xl border bg-card px-5 py-8 md:px-10 md:py-10">
      <p className="sr-only" aria-live="polite">{announcement(left, plannedMinutes)}</p>
      <div className="flex flex-col gap-3">
        <Label>Focus</Label>
        <p className="font-heading text-7xl font-semibold leading-none tracking-tight tabular md:text-8xl" role="timer">{clock}</p>
        <Line done={progress(startedAt, plannedMinutes, now)} className="flex motion-reduce:hidden" />
        <Line done={progress(startedAt, plannedMinutes, lastWholeMinute(startedAt, now))} className="hidden motion-reduce:flex" />
      </div>
      <h2 className="font-heading text-3xl font-semibold tracking-tight text-balance wrap-anywhere md:text-4xl">{task.title}</h2>
      {task.firstStep && (
        <div className="flex flex-col gap-2">
          <Label>First step</Label>
          <p className="text-lg leading-relaxed wrap-anywhere">{task.firstStep}</p>
        </div>
      )}
      {finished ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button className="h-12 px-8" disabled={busy} onClick={onDone}>Done</Button>
          <Button variant="outline" className="h-12 px-5" disabled={busy} onClick={onMoreTime}>Need more time</Button>
          <Button variant="outline" className="h-12 px-5" disabled={busy} onClick={onStuck}>Stuck</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" className="h-12 px-6" disabled={busy} onClick={() => setEndedEarly(startedAt)}>I’m done</Button>
          <Button variant="ghost" className="h-12 px-5 sm:ml-auto" disabled={busy} onClick={onStop}>Stop</Button>
        </div>
      )}
    </section>
  )
}
