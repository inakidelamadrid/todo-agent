/** The Visor logo at rest is a face or a check. Everything between is a blend. */
export type VisorPose = 'face' | 'check'

type Point = readonly [x: number, y: number]
type Dot = { readonly cx: number; readonly cy: number; readonly r: number }

/** Everything that moves, in the logo's 96 x 96 space. */
export type VisorFrame = {
  /** Size of the whole logo around its center. Only leaves 1 for the snap at the end. */
  readonly scale: number
  /** The purple center: a wide pill for the face, a full circle for the check. */
  readonly center: { readonly y: number; readonly height: number; readonly radius: number }
  readonly topRowY: number
  readonly bottomRowY: number
  /** How much of the center's color the two rows have taken on, 0 to 1. */
  readonly tint: number
  /** The soft skin that joins the rows to the center while they merge. */
  readonly skin: string
  readonly line: string
  readonly lineWidth: number
  readonly eyes: readonly [Dot, Dot]
}

type Shape = {
  readonly points: readonly [Point, Point, Point]
  readonly lineWidth: number
  readonly eyeRadius: number
}

const MIDDLE = 48
const HALF_WIDTH = 42
const ROW = { halfWidth: 26, height: 14 } as const
const SKIN_POINTS = 120

const FACE: Shape = { points: [[32, 48], [48, 48], [64, 48]], lineWidth: 5, eyeRadius: 8 }
const CHECK: Shape = { points: [[29, 49.5], [42, 62.5], [67.5, 37]], lineWidth: 10, eyeRadius: 5 }

const round = (n: number): number => Math.round(n * 100) / 100
const clamp = (n: number): number => Math.min(1, Math.max(0, n))
const mix = (from: number, to: number, t: number): number => round(from + (to - from) * t)
const mixPoint = (from: Point, to: Point, t: number): Point => [mix(from[0], to[0], t), mix(from[1], to[1], t)]
/** Eases from 0 to 1 while t travels from `start` to `end`. */
const during = (start: number, end: number, t: number): number => {
  const p = clamp((t - start) / (end - start))
  return p * p * (3 - 2 * p)
}

/** Distance from a point to a pill centered on `cy`. Negative means inside. */
const pillDistance = (x: number, y: number, cy: number, halfWidth: number, halfHeight: number): number =>
  Math.hypot(Math.max(Math.abs(x) - halfWidth + halfHeight, 0), y - cy) - halfHeight

/** Joins two distances with a rounded inner corner of size k. */
const softUnion = (a: number, b: number, k: number): number =>
  k <= 0 ? Math.min(a, b) : Math.min(a, b) - Math.max(k - Math.abs(a - b), 0) ** 2 / (4 * k)

/** Outline of the center and any row touching it, walked outward from the middle. */
const skinPath = (halfHeight: number, rowCenter: number, softness: number): string => {
  const touching = rowCenter - ROW.height / 2 < halfHeight
  const distance = (x: number, y: number): number => {
    const center = pillDistance(x, y, 0, HALF_WIDTH, halfHeight)
    return touching
      ? softUnion(center, pillDistance(x, Math.abs(y), rowCenter, ROW.halfWidth, ROW.height / 2), softness)
      : center
  }
  const edge = (index: number): string => {
    const angle = (index / SKIN_POINTS) * 2 * Math.PI
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)]
    const reach = Array.from({ length: 32 }).reduce<number>((r) => r - distance(r * dx, r * dy), 0)
    return `${round(MIDDLE + reach * dx)} ${round(MIDDLE + reach * dy)}`
  }
  return `M${Array.from({ length: SKIN_POINTS }, (_, index) => edge(index)).join('L')}Z`
}

/** Where each pose sits on the 0 to 1 scale. */
export const POSE: Readonly<Record<VisorPose, number>> = { face: 0, check: 1 }

/**
 * t = 0 is the face, t = 1 is the check in a circle.
 * The rows sink into the center as it grows, and the two eyes become the check's two ends.
 */
export const visorFrame = (t: number): VisorFrame => {
  const settled = clamp(t)
  const height = mix(34, 2 * HALF_WIDTH, during(0.2, 1, settled))
  const topRowY = mix(10, 24, during(0, 0.6, settled))
  const overlap = topRowY + ROW.height - (MIDDLE - height / 2)
  const softness = Math.min(12, Math.max(0, overlap) * 1.5) * (1 - during(0.7, 1, settled))
  const draw = during(0.1, 1, settled)
  const start = mixPoint(FACE.points[0], CHECK.points[0], draw)
  const elbow = mixPoint(FACE.points[1], CHECK.points[1], draw)
  const end = mixPoint(FACE.points[2], CHECK.points[2], draw)
  const r = mix(FACE.eyeRadius, CHECK.eyeRadius, draw)
  return {
    scale: Math.round((1 + (t - settled) * 0.7) * 1000) / 1000,
    center: { y: round(MIDDLE - height / 2), height, radius: round(height / 2) },
    topRowY,
    bottomRowY: round(2 * MIDDLE - topRowY - ROW.height),
    tint: round(during(0, 0.3, settled)),
    skin: skinPath(height / 2, MIDDLE - topRowY - ROW.height / 2, softness),
    line: `M${start.join(' ')}L${elbow.join(' ')}L${end.join(' ')}`,
    lineWidth: mix(FACE.lineWidth, CHECK.lineWidth, draw),
    eyes: [
      { cx: start[0], cy: start[1], r },
      { cx: end[0], cy: end[1], r },
    ],
  }
}

/** Gathers speed, then overshoots a little, so the circle lands with a small snap. */
export const easeSnap = (p: number): number => {
  const q = p ** 2.2 - 1
  return 1 + 2.4 * q ** 3 + 1.4 * q ** 2
}
