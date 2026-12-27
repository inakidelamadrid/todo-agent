import { useState } from 'react'
import { parseAnswer, serializeAnswer, type NowAnswer } from './model/lastAnswer'

const KEY = 'now:lastAnswer:v1'

// Storage is a convenience: reading or writing it can throw when blocked.
const load = (): NowAnswer => {
  try {
    return parseAnswer(window.localStorage.getItem(KEY))
  } catch {
    return parseAnswer(null)
  }
}

const save = (answer: NowAnswer) => {
  try {
    window.localStorage.setItem(KEY, serializeAnswer(answer))
  } catch {
    // Nothing to remember; the answer still applies to this visit.
  }
}

/** The last answer, remembered in this browser. */
export const useLastNowAnswer = () => {
  const [answer, setAnswer] = useState(load)
  const remember = (next: NowAnswer) => {
    setAnswer(next)
    save(next)
  }
  return [answer, remember] as const
}
