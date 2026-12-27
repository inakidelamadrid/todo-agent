import { useState } from 'react'
import { parseLength } from './model/timer'

const KEY = 'focus:lastLength:v1'

// Storage is a convenience: reading or writing it can throw when blocked.
const load = (): number => {
  try {
    return parseLength(window.localStorage.getItem(KEY))
  } catch {
    return parseLength(null)
  }
}

/** The last chosen session length, remembered in this browser. */
export const useLastLength = () => {
  const [minutes, setMinutes] = useState(load)
  const remember = (next: number) => {
    setMinutes(next)
    try {
      window.localStorage.setItem(KEY, String(next))
    } catch {
      // Nothing to remember; the choice still applies to this visit.
    }
  }
  return [minutes, remember] as const
}
