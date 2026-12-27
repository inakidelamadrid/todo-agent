import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { focusApi, type FocusOutcome } from '@/features/focus/api/client'
import { FocusTimer } from '@/features/focus/components/FocusTimer'
import { LengthPicker } from '@/features/focus/components/LengthPicker'
import { useLastLength } from '@/features/focus/useLastLength'
import { useNow } from '@/features/focus/useNow'
import type { Task } from '@/features/tasks/model/types'
import { isApiError, nowApi } from './api/client'
import { type FocusState, type NowEvent, type Session, STUCK_MINUTES } from './model/flow'

interface NowFocusProps {
  readonly state: FocusState
  readonly dispatch: (event: NowEvent) => void
  /** Snoozes the task until tomorrow and asks for another. */
  readonly onNotToday: () => Promise<void>
  /** The task changed on the server. */
  readonly onTaskDone: () => void
}

const Timer = ({ session, ...props }: { readonly session: Session; readonly task: Task; readonly busy: boolean } & Record<'onDone' | 'onMoreTime' | 'onStuck' | 'onStop', () => void>) => (
  <FocusTimer {...props} plannedMinutes={session.minutes} startedAt={session.startedAt} now={useNow()} />
)

/** A session that already ended (a retry after a lost reply) counts as ended. */
const end = (id: string, outcome: FocusOutcome) =>
  focusApi.endSession(id, outcome).catch((e: unknown) => {
    if (!isApiError(e) || e.status !== 409) throw e
  })

/** The steps after Start: choose a length, focus, and end calmly. */
export const NowFocus = ({ state, dispatch, onNotToday, onTaskDone }: NowFocusProps) => {
  const [busy, setBusy] = useState(false)
  const [minutes, setMinutes] = useLastLength()
  const { pick, suggestionId } = state.result
  if (!pick) return null

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    try {
      await work()
    } catch (e) {
      toast.error(isApiError(e) && e.status > 0 && e.status < 500 ? e.message : 'That didn’t go through. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const begin = async (length: number) => {
    const id = await focusApi.startSession(pick.task.id, length)
    dispatch({ type: 'began', session: { id, minutes: length, startedAt: Date.now() } })
  }

  if (state.step === 'picking-length') {
    return (
      <section className="flex flex-col gap-7 rounded-xl border bg-card px-5 py-8 md:px-10">
        <h2 className="font-heading text-3xl font-semibold tracking-tight text-balance wrap-anywhere">{pick.task.title}</h2>
        <LengthPicker value={minutes} onChange={setMinutes} />
        <div className="flex gap-2">
          <Button className="h-12 px-8" disabled={busy} onClick={() => void run(() => begin(minutes))}>Start timer</Button>
          <Button variant="ghost" className="h-12 px-5" disabled={busy} onClick={() => dispatch({ type: 'back' })}>Back</Button>
        </div>
      </section>
    )
  }

  if (state.step === 'stuck') {
    return (
      <section className="flex flex-col gap-6 rounded-xl border bg-card px-5 py-8 md:px-10">
        <h2 className="font-heading text-3xl font-semibold text-balance">Stuck is useful information.</h2>
        <p className="leading-relaxed text-muted-foreground">Try only the first step for 5 minutes, or let it go for today.</p>
        {pick.task.firstStep && <p className="text-lg leading-relaxed wrap-anywhere">{pick.task.firstStep}</p>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button className="h-12 px-8" disabled={busy} onClick={() => void run(() => begin(STUCK_MINUTES))}>5 more minutes</Button>
          <Button variant="ghost" className="h-12 px-5" disabled={busy} onClick={() => void run(onNotToday)}>Not today</Button>
        </div>
      </section>
    )
  }

  const { session } = state
  const endThen = (outcome: FocusOutcome, then: () => void | Promise<void>) =>
    void run(async () => {
      await end(session.id, outcome)
      await then()
    })

  return (
    <Timer
      key={session.id}
      session={session}
      task={pick.task}
      busy={busy}
      onDone={() =>
        endThen('done', async () => {
          // Recorded only now: a suggestion takes one answer, and Stop must leave the card usable.
          // The task is already done, so a failure here isn't worth reporting.
          if (suggestionId) await nowApi.recordAction(suggestionId, 'started').catch(() => {})
          toast('Done.')
          onTaskDone()
          dispatch({ type: 'reset' })
        })
      }
      onMoreTime={() =>
        endThen('more-time', () =>
          begin(session.minutes).catch((e: unknown) => {
            // The old session is over, so don't leave its timer on screen.
            dispatch({ type: 'start-over' })
            throw e
          }),
        )
      }
      onStuck={() => endThen('stuck', () => dispatch({ type: 'stuck' }))}
      onStop={() => endThen('abandoned', () => dispatch({ type: 'back' }))}
    />
  )
}
