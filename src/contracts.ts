// Coordinates use SVG axes. Index 1 is north, numbering clockwise.
export interface Point {
  x: number
  y: number
}

export interface Anchor {
  occurrence?: string
  hostId: string
  dormant?: Point // absolute endpoint while its fallback is occupied
  index: number // 0 = center, 1..count = rim, keep original on fallback
}

export interface Endpoint extends Point {
  bearing?: number // retain a chosen direction at zero distance
  anchor?: Anchor // x,y are absolute when free, relative offsets when attached
}

export type RadialKind = 'Arc' | 'Star' | 'Spiral' | 'Dot' | 'Petal' | 'Leaf' | 'Symbol' | 'Band' | 'Group'
export interface Knot { point: Endpoint, in: Point, out: Point, smooth?: boolean }
export interface Curve { knots: Knot[], out: Point, in: Point, extendStart?: number, extendEnd?: number }
export type Matrix = [number, number, number, number, number, number]
export interface Instance { opacity?: number, node: Primitive, matrix: Matrix, key: string }
export interface Paint { stroke?: string, fill?: string, width?: number, opacity?: number }
export interface Repeat {
  fixed?: (Point & { angle: number, slot?: number })[]
  mode: 'around' | 'points' | 'mirror'
  count: number
  span?: number
  start?: number
  offset?: number
  scale?: number
  rotation?: number
  hostId?: string
  points?: 'tips' | 'midpoints' | 'intersections' | 'inner'
  every?: number
  first?: number
  custom?: number[]
}
export interface Lettering {
  message: string
  size: number
  mode: 'spread' | 'compact' | 'fixed'
  span?: number
  spacing?: number
  align?: 'start' | 'middle' | 'end'
  traditions?: string[]
  glyphs?: string[]
  manual?: number[]
  flip?: boolean
}
export interface Weave {
  rule: 'joined' | 'alternate' | 'flip' | 'left' | 'right' | 'over' | 'under'
  ids: string[]
  gap: number
}

export interface Effect {
  target?: 'scale' | 'rotation' | 'offset' | 'opacity'
  bearing?: number
  seconds: number
  phase: number
  reverse?: boolean
  low: number
  high: number
  smoothing: number
}
interface BaseNode {
  motion?: Partial<Record<'Spin'|'Orbit'|'Pulse'|'Flash', Effect>>
  parentId?: string
  hidden?: boolean
  collapsed?: boolean
  scale?: number
  lockWidth?: boolean
  lockSpacing?: boolean
  paint?: Paint
  styleId?: string
  hideBelow?: boolean
  showThrough?: string[]

  rotation?: number
  id: string
  name: string
  pinned?: boolean
  guide: boolean
}

export interface CircleNode extends BaseNode {
  kind?: RadialKind
  shift?: Point
  bend?: number // signed SVG units at edge midpoint
  rounding?: number // SVG units
  hiddenEdges?: number[] // 1-based
  span?: number // arc degrees
  inner?: number // inner radius in SVG units
  step?: number // star, absent/1 for radial
  turns?: number
  left?: number // petal side width in SVG units
  right?: number
  repeat?: Repeat
  text?: Lettering
  polygon?: true
  radiusAnchor?: Anchor
  type: 'circle'
  center: Endpoint
  radius: number
  count: number
}

export interface LineNode extends BaseNode {
  path?: Curve
  direction?: { angle: number, length: number } // measured from the evaluated start
  type: 'line'
  start: Endpoint
  end: Endpoint
}

export type Shape = CircleNode | LineNode
export interface Artwork {
  styles?: Record<string, Paint>
  weaves?: Weave[]
  version: 1
  id: string
  name: string
  nodes: Shape[] // bottom to top
}

export interface View {
  x: number // world coordinates at viewport center
  y: number
  zoom: number
  showGuides: boolean
}

export interface Workspace {
  tabs: string[]
  activeId: string
  views: Record<string, View>
}

export interface SnapPoint extends Point {
  anchor: Anchor
}

export type Primitive =
  | (CircleNode & { anchors: SnapPoint[] })
  | LineNode

// src/core/index.ts exports each Geometry method as a named function.
// evaluate throws on a dependency cycle. Resolved endpoints are absolute.
// Hidden guides still supply anchors via anchors(), including line endpoints
// (indices 1 and 2) and midpoint (0). Time is in seconds.
export interface Geometry {
  evaluate(doc: Artwork, time?: number, showGuides?: boolean): Primitive[]
  anchors(doc: Artwork): SnapPoint[]
  setCount(doc: Artwork, id: string, count: number): Artwork
  canAttach(doc: Artwork, nodeId: string, anchor: Anchor): boolean
}

export interface Saved {
  doc: Artwork
  revision: number
}

// src/storage/index.ts exports openStorage(): Promise<StorageSession>.
// Storage owns window identity, queues, revisions and recovery.
// restore() returns null workspace for a fresh start. Library opens first. On conflict, save()
// returns the recovery copy with a new ID. Editor remaps its tab and view.
// Failures reject. Editor tracks pending saves and retries failed writes.
export interface StorageSession {
  list(): Promise<Artwork[]>
  manage(id: string, replacement: Artwork | null): Promise<void>
  load(id: string): Promise<Artwork>
  restore(): Promise<{ workspace: Workspace | null; documents: Saved[] }>
  save(doc: Artwork): Promise<Saved>
  saveWorkspace(workspace: Workspace): Promise<void>
  flush(): Promise<void>
}

// src/editor/App.tsx exports default App, no props. Editor imports
// ../core and ../storage directly and owns initialization and styles.
