import { useEffect, useState, useSyncExternalStore } from 'react'
import { apiGate } from './apiGate'
import type { WakePhase } from './wakeGate'

const NOTICE_DELAY_MS = 1_500

export const noticeFor = (phase: WakePhase, waitedMs: number): 'waking' | 'gave-up' | null => {
  if (phase === 'gave-up') return 'gave-up'
  return phase === 'waking' && waitedMs >= NOTICE_DELAY_MS ? 'waking' : null
}

/** Observes the shared gate; only the waking phase is delayed. */
export const useWakeNotice = (): 'waking' | 'gave-up' | null => {
  const phase = useSyncExternalStore(apiGate.subscribe, apiGate.phase)
  const [delay, setDelay] = useState<{ readonly phase: WakePhase; readonly waitedMs: number }>({ phase, waitedMs: 0 })
  if (delay.phase !== phase) setDelay({ phase, waitedMs: 0 })

  useEffect(() => {
    if (phase !== 'waking') return
    const timer = window.setTimeout(() => setDelay({ phase, waitedMs: NOTICE_DELAY_MS }), NOTICE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [phase])

  return noticeFor(phase, delay.phase === phase ? delay.waitedMs : 0)
}
