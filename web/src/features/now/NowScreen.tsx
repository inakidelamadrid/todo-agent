import { useReducer, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useTasksStore } from '@/features/tasks/store/useTasksStore'
import { isApiError, nowApi } from './api/client'
import { NowCard, type NowCardView } from './components/NowCard'
import { NowQuestions } from './components/NowQuestions'
import { INITIAL_STATE, isFocusState, MAX_REROLLS, nowReducer, type NowState } from './model/flow'
import { EMPTY_ANSWER, type NowAnswer } from './model/lastAnswer'
import type { NowRequest, SuggestionAction } from './model/types'
import { NowFocus } from './NowFocus'
import { useLastNowAnswer } from './useLastNowAnswer'

const errorMessage = (e: unknown): string =>
  isApiError(e) && e.status > 0 && e.status < 500
    ? e.message
    : 'The API isn’t answering. Check that it’s running (make api-dev), then try again.'

/** A snoozed task must leave the cached task list too. */
const refreshTasks = () => {
  const { status, load } = useTasksStore.getState()
  if (status !== 'idle') void load()
}

const cardView = (state: NowState): NowCardView | null => {
  if (state.step === 'break' || state.step === 'nothing-fits') return { kind: state.step }
  if (state.step !== 'showing' || !state.result.pick) return null
  return { kind: 'pick', pick: state.result.pick, rerollsLeft: MAX_REROLLS - state.rerolls }
}

export const NowScreen = () => {
  const [state, dispatch] = useReducer(nowReducer, INITIAL_STATE)
  const [answer, remember] = useLastNowAnswer()
  const [busy, setBusy] = useState(false)
  // What was last asked, so "Another" and "Not today" ask the same question.
  const request = useRef<NowRequest>({ ...EMPTY_ANSWER, context: null })

  const ask = async () => {
    dispatch({ type: 'ask' })
    try {
      dispatch({ type: 'received', result: await nowApi.askNow(request.current) })
    } catch (e) {
      dispatch({ type: 'failed', message: errorMessage(e) })
    }
  }

  const askWith = (chosen: NowAnswer) => {
    request.current = { ...chosen, context: null }
    void ask()
  }

  /** Records the action on the shown card, then moves on; the buttons wait meanwhile. */
  const act = async (action: SuggestionAction, then: () => void) => {
    if (state.step !== 'showing' || !state.result.suggestionId) return
    setBusy(true)
    try {
      await nowApi.recordAction(state.result.suggestionId, action)
      then()
    } catch (e) {
      dispatch({ type: 'failed', message: errorMessage(e) })
    } finally {
      setBusy(false)
    }
  }

  const onAnother = () =>
    void act('rerolled', () => {
      dispatch({ type: 'rerolled' })
      // The third reroll is the break: nothing left to ask.
      if (nowReducer(state, { type: 'rerolled' }).step === 'loading') void ask()
    })

  const afterNotToday = () => {
    toast('Okay, it’s off today’s list.')
    refreshTasks()
    void ask()
  }

  const onNotToday = () => void act('not-today', afterNotToday)

  /** "Not today" from the stuck card: the suggestion hasn't been answered yet. */
  const snoozeFocused = async () => {
    if (!isFocusState(state) || !state.result.suggestionId) return
    await nowApi.recordAction(state.result.suggestionId, 'not-today')
    afterNotToday()
  }

  const view = cardView(state)

  return (
    <div className="mx-auto flex max-w-[44rem] flex-col gap-8 px-4 py-6 md:px-8 md:py-12">
      <h1 className={state.step === 'asking' ? 'font-heading text-4xl font-semibold tracking-tight md:text-5xl' : 'sr-only'}>What now?</h1>
      {state.step === 'asking' && (
        <NowQuestions value={answer} onChange={remember} onAsk={() => askWith(answer)} onSkip={() => askWith(EMPTY_ANSWER)} />
      )}
      {state.step === 'loading' && (
        <div role="status" aria-label="Finding one thing" className="h-80 animate-pulse rounded-xl border bg-card motion-reduce:animate-none" />
      )}
      {state.step === 'error' && (
        <section role="alert" className="flex flex-col items-start gap-4 rounded-xl border bg-card px-6 py-8">
          <h2 className="font-heading text-2xl font-semibold">That didn’t go through</h2>
          <p className="text-muted-foreground">{state.message}</p>
          <Button variant="outline" onClick={() => void ask()}>Try again</Button>
        </section>
      )}
      {isFocusState(state) && <NowFocus state={state} dispatch={dispatch} onNotToday={snoozeFocused} onTaskDone={refreshTasks} />}
      {view && (
        <NowCard
          view={view}
          busy={busy}
          onStart={() => dispatch({ type: 'start' })}
          onAnother={onAnother}
          onNotToday={onNotToday}
          onAskAgain={() => dispatch({ type: 'reset' })}
        />
      )}
    </div>
  )
}
