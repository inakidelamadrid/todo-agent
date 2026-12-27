import type { NowResult } from './types'

/** The third "Another" offers a break instead of a fourth card. */
export const MAX_REROLLS = 3

/** The short retry offered after "Stuck". */
export const STUCK_MINUTES = 5

export interface Session {
  readonly id: string
  readonly minutes: number
  readonly startedAt: number
}

/** The steps after Start. Each keeps the card, so Stop can go back to it. */
export type FocusState = { readonly result: NowResult; readonly rerolls: number } & (
  | { readonly step: 'picking-length' }
  | { readonly step: 'focusing'; readonly session: Session }
  | { readonly step: 'stuck' }
)

export type NowState =
  | FocusState
  | { readonly step: 'asking' }
  | { readonly step: 'loading'; readonly rerolls: number }
  | { readonly step: 'showing'; readonly result: NowResult; readonly rerolls: number }
  | { readonly step: 'break' }
  | { readonly step: 'nothing-fits' }
  | { readonly step: 'error'; readonly message: string; readonly rerolls: number }

export type NowEvent =
  | { readonly type: 'ask' }
  | { readonly type: 'received'; readonly result: NowResult }
  | { readonly type: 'rerolled' }
  | { readonly type: 'failed'; readonly message: string }
  | { readonly type: 'reset' }
  | { readonly type: 'start' }
  | { readonly type: 'began'; readonly session: Session }
  | { readonly type: 'stuck' }
  | { readonly type: 'back' }
  | { readonly type: 'start-over' }

export const INITIAL_STATE: NowState = { step: 'asking' }

const rerollsOf = (state: NowState): number =>
  state.step === 'break' ? MAX_REROLLS : 'rerolls' in state ? state.rerolls : 0

export const isFocusState = (state: NowState): state is FocusState =>
  state.step === 'picking-length' || state.step === 'focusing' || state.step === 'stuck'

/** Every flow rule. `ask` keeps the reroll count (not today, try again); `reset` starts over. */
export const nowReducer = (state: NowState, event: NowEvent): NowState => {
  switch (event.type) {
    case 'ask':
      return { step: 'loading', rerolls: rerollsOf(state) }
    case 'received':
      if (state.step !== 'loading') return state
      return event.result.pick ? { step: 'showing', result: event.result, rerolls: state.rerolls } : { step: 'nothing-fits' }
    case 'rerolled': {
      const rerolls = rerollsOf(state) + 1
      return rerolls >= MAX_REROLLS ? { step: 'break' } : { step: 'loading', rerolls }
    }
    case 'failed':
      return { step: 'error', message: event.message, rerolls: rerollsOf(state) }
    case 'reset':
      return INITIAL_STATE
    case 'start':
      return state.step === 'showing' ? { ...state, step: 'picking-length' } : state
    case 'began':
      return isFocusState(state) ? { step: 'focusing', result: state.result, rerolls: state.rerolls, session: event.session } : state
    case 'stuck':
      return state.step === 'focusing' ? { step: 'stuck', result: state.result, rerolls: state.rerolls } : state
    case 'back':
      return isFocusState(state) ? { step: 'showing', result: state.result, rerolls: state.rerolls } : state
    case 'start-over':
      return isFocusState(state) ? { step: 'picking-length', result: state.result, rerolls: state.rerolls } : state
  }
}

export const anotherLabel = (rerollsLeft: number): string =>
  rerollsLeft > 0 ? `Another · ${rerollsLeft} left` : 'Another'
