import { useEffect, useRef, useState } from 'react'
import { easeSnap, POSE, visorFrame, type VisorPose } from './visorFrame'
import './visor.css'

const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A row's own color, blended toward the center's color as it merges. */
const rowFill = (color: string, tint: number): string =>
  tint === 0 ? color : `color-mix(in oklab, var(--visor-center) ${tint * 100}%, ${color})`

/** Follows `pose`. A change mid-morph continues from where the logo is now. */
const useMorph = (pose: VisorPose, durationMs: number): number => {
  const [t, setT] = useState(POSE[pose])
  const current = useRef(t)

  useEffect(() => {
    const from = current.current
    const to = POSE[pose]
    if (from === to) return
    const startedAt = performance.now()
    const duration = prefersReducedMotion() ? 0 : durationMs
    let request = 0
    const step = (now: number) => {
      const p = duration === 0 ? 1 : Math.min(1, Math.max(0, now - startedAt) / duration)
      current.current = from + (to - from) * easeSnap(p)
      setT(current.current)
      if (p < 1) request = requestAnimationFrame(step)
    }
    request = requestAnimationFrame(step)
    return () => cancelAnimationFrame(request)
  }, [pose, durationMs])

  return t
}

type VisorMarkProps = {
  readonly pose?: VisorPose
  readonly durationMs?: number
  /** Accessible name. Leave it out when the product name is written beside the logo. */
  readonly title?: string
  readonly className?: string
}

export const VisorMark = ({ pose = 'face', durationMs = 900, title, className }: VisorMarkProps) => {
  const frame = visorFrame(useMorph(pose, durationMs))
  return (
    <svg
      viewBox="0 0 96 96"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <g transform={`translate(48 48) scale(${frame.scale}) translate(-48 -48)`}>
        <rect x="22" y={frame.topRowY} width="52" height="14" rx="7" fill={rowFill('var(--visor-top)', frame.tint)} />
        <rect x="22" y={frame.bottomRowY} width="52" height="14" rx="7" fill={rowFill('var(--visor-bottom)', frame.tint)} />
        <path d={frame.skin} fill="var(--visor-center)" />
        <rect
          x="6"
          y={frame.center.y}
          width="84"
          height={frame.center.height}
          rx={frame.center.radius}
          fill="var(--visor-center)"
        />
        <path
          d={frame.line}
          fill="none"
          stroke="var(--visor-face)"
          strokeWidth={frame.lineWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {frame.eyes.map((eye, side) => (
          <circle key={side} {...eye} fill="var(--visor-face)" />
        ))}
      </g>
    </svg>
  )
}
