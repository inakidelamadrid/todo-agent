import { useEffect, useRef } from 'react'

export interface KeyLike {
  readonly key: string
  readonly metaKey: boolean
  readonly ctrlKey: boolean
  readonly altKey: boolean
  readonly isComposing: boolean
  readonly target: { readonly tagName?: string; readonly isContentEditable?: boolean } | null
}

const TYPING_TAGS: ReadonlySet<string> = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

const isTyping = (target: KeyLike['target']): boolean =>
  !!target && (TYPING_TAGS.has(target.tagName ?? '') || !!target.isContentEditable)

/** Pure: true when `e` is a bare press of `key` outside any field. */
export const shouldHandleShortcut = (e: KeyLike, key: string): boolean =>
  e.key === key && !e.metaKey && !e.ctrlKey && !e.altKey && !e.isComposing && !isTyping(e.target)

/** The one side effect: a window keydown listener, removed on unmount. */
export const useShortcut = (key: string, handler: () => void): void => {
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null
      if (!shouldHandleShortcut({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey, isComposing: e.isComposing, target }, key)) return
      e.preventDefault()
      latest.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [key])
}
