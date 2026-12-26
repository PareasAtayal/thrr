export type Point = [number, number]

export interface BellyItem {
  r: Range
  from?: Point
  el?: HTMLSpanElement
  pop?: number
  q?: Point
  last?: number
  off?: boolean
  hum?: boolean
  drift?: [number, number, number]
}

export interface PetState {
  x: number
  y: number
  vx: number
  vy: number
  a: number
  sq: number
  gulp: number
  stretch: number
  t: number
  arms: number[]
  ext: number
  aim: ((armIndex: number) => Point) | null
  face: (() => number) | null
  h: number
  ph: number
  press: number
  dash: number
  w: number
  z: number
}

export interface RoomBounds {
  l: number
  r: number
  t: number
  b: number
}

export interface AroundItem {
  r: Range
  d: number
}

export interface PetContext {
  pet: PetState
  size: () => number
  getShrink: () => number
  xf: (x: number, y: number) => Point
  mouth: () => Point
  P: (pt: Point) => string
  L: (...pts: Point[]) => string
  anim: (ms: number, fn: (p: number, dt: number) => boolean | void, free?: boolean) => Promise<void>
  wait: (ms: number) => Promise<void>
  rnd: (a: number, b: number) => number
  lerp: (a: number, b: number, t: number) => number
  pick: <T>(arr: T[]) => T
  ease: (t: number) => number
  clamp: (v: number, a: number, b: number) => number
  swimTo: (x: number, y: number, free?: boolean) => Promise<void>
  swim: () => Promise<void>
  reach: (arms: number[], aim: (i: number) => Point, ms?: number) => Promise<void>
  back: (ms: number) => Promise<void>
  turn: (at: () => Point) => Promise<void>
  mid: (r: Range) => Point
  bit: (r: Range) => HTMLSpanElement
  put: (el: HTMLSpanElement, pt: Point, s?: number, rot?: number) => void
  setHeld: (el: HTMLSpanElement | null) => void
  eaten: Highlight | null
  belly: BellyItem[]
  loose: HTMLSpanElement[]
  spit: () => void
  quiet: (ms: number) => boolean
  isReaderBusy: () => boolean
  isEatAllowedNode: (node: Node) => boolean
  seen: (rect: DOMRect) => boolean
  room: () => RoomBounds
  calmSwimMs: number
  calmPrankMs: number
  swapMax: number
  dotMax: number
  isOn: () => boolean
  isBusy: () => boolean
  isLeaving: () => boolean
  ensureInkEl: () => SVGGElement
  ensureBitsRoot: () => HTMLDivElement
  ensureAuraEl: () => SVGCircleElement
  ensureLampEl: () => SVGPathElement
  buttonWhitelistSelectors: string[]
}

export interface PetSpecies {
  name: string
  C: Point
  mouth: Point
  reachMs: number
  still?: boolean
  dim?: number
  sing?: number
  path: (t: number, st: number) => string
  belly?: () => string
  lamp?: () => void
  swimTo: (x: number, y: number) => Promise<void>
  roam?: () => Promise<void>
  stand?: (m: Point) => Point
  tick?: (dt: number) => void
  pitch?: (v: number) => number
  idle?: () => void
  eat: (w: Range[]) => Promise<void>
  aimAt: (at: () => Point) => Promise<void>
  hit: (at: () => Point, n: number, flash: () => void) => Promise<void>
  unhit: () => Promise<void>
  startle: () => Promise<void>
  reset?: () => void
  onOut?: () => void
}
