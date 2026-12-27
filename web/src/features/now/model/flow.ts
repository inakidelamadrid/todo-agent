import type { NowResult } from './types'

/** The third "Another" offers a break instead of a fourth card. */
export const MAX_REROLLS = 3

export type NowState =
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

export const INITIAL_STATE: NowState = { step: 'asking' }

const rerollsOf = (state: NowState): number =>
  state.step === 'break' ? MAX_REROLLS : 'rerolls' in state ? state.rerolls : 0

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
  }
}

export const anotherLabel = (rerollsLeft: number): string =>
  rerollsLeft > 0 ? `Another · ${rerollsLeft} left` : 'Another'
