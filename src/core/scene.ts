import { frames } from './motion'
import type { Artwork, Instance, Matrix, Point, Primitive, Repeat, SnapPoint } from '../contracts'
import { project, polar } from './math'
import { evaluate, snapPoints } from './index'

export const SCENE_LIMIT = 20_000
type Scene = Instance[] & { truncated?: boolean }

export const identity: Matrix = [1, 0, 0, 1, 0, 0]

export function transformPoint([a,b,c,d,e,f]: Matrix, point: Point): Point {
  return { x: a * point.x + c * point.y + e, y: b * point.x + d * point.y + f }
}

export function inversePoint([a,b,c,d,e,f]: Matrix, point: Point): Point {
  const det = a*d - b*c
  if (!det) throw new Error('Singular transform')
  const x = point.x - e, y = point.y - f
  return { x: (d*x - c*y)/det, y: (a*y - b*x)/det }
}

export function compose([a,b,c,d,e,f]: Matrix, [g,h,i,j,k,l]: Matrix): Matrix {
  return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f]
}

export function frame(pivot: Point, destination: Point, angle: number, scale: number, mirror = false): Matrix {
  const theta = angle * Math.PI / 180
  const cos = Math.cos(theta) * scale, sin = Math.sin(theta) * scale
  const a = mirror ? -cos : cos, b = mirror ? -sin : sin
  return [a,b,-sin,cos,destination.x-a*pivot.x+sin*pivot.y,destination.y-b*pivot.x-cos*pivot.y]
}

export function local(node: Primitive): Matrix {
  const pivot = node.type === 'line' ? node.start : node.center
  const group = node.type === 'circle' && node.kind === 'Group'
  const shift = group && node.shift
  const motion = frames.get(node)
  const destination = {
    x: pivot.x + (shift ? shift.x : 0) + (motion?.offset?.x ?? 0),
    y: pivot.y + (shift ? shift.y : 0) + (motion?.offset?.y ?? 0),
  }
  const base = frame(pivot, destination, (group ? node.rotation ?? 0 : 0) + (motion?.spin ?? 0),
    (node.scale ?? 1) * (motion?.scale ?? 1))
  return motion?.orbit ? compose(frame(motion.pivot, motion.pivot, motion.orbit, 1), base) : base
}

export function repeatPoints(host: Primitive, repeat: Repeat): SnapPoint[] {
  const family = { tips: 0, midpoints: 1000, inner: 2000, intersections: 3000 }[repeat.points ?? 'tips']
  const points = snapPoints(host).filter(p => p.anchor.index > family && p.anchor.index <= family + 1000)
  const first = Math.round(repeat.first ?? 1), every = Math.max(1, Math.round(repeat.every ?? 1))
  const choices = new Set(repeat.custom)
  if (repeat.custom && !choices.has(points.length)) {
    const missing = [...choices].filter(index => index > points.length)
    if (missing.length === 1) choices.add(points.length)
  }
  const seen = new Set<string>()
  return points.filter((point, i) => {
    if (repeat.custom ? !choices.has(i + 1) : i + 1 < first || (i + 1 - first) % every !== 0) return false
    const position = point.x.toFixed(7) + ',' + point.y.toFixed(7)
    if (seen.has(position)) return false
    seen.add(position)
    return true
  })
}

export function pointPlacements(node: Primitive, host: Primitive, hostFrame: Matrix, targetFrame: Matrix) {
  if (node.type !== 'circle' || !node.repeat) return []
  const repeat = node.repeat
  const relative = (point: Point) => inversePoint(targetFrame, transformPoint(hostFrame, point))
  const origin = relative(host.type === 'circle' ? host.center : host.start)
  const points = repeatPoints(host, repeat)
  // Preserve the original choice even when a smaller host lends its final slot.
  const familySize = repeat.custom ? repeatPoints(host, { ...repeat, custom: undefined, first: 1, every: 1 }).length : 0
  return points.map(point => {
    const destination = relative(point)
    const index = (point.anchor.index - 1) % 1000 + 1
    const slot = repeat.custom && !repeat.custom.includes(index)
      ? repeat.custom.find(choice => choice > familySize) ?? index : index
    return { ...destination, angle: polar(origin, destination).angle, slot }
  })
}

type Lookup = (id: string) => Primitive | undefined

// Resolve a source branch once, regardless of the number of displayed copies.
export function transforms(lookup: Lookup) {
  const cache = new Map<string, Matrix[]>()
  const resolving = new Set<string>()
  const ids = new Map<string, number[]>()
  function copyId(node: Primitive, i: number) {
    return ids.get(node.id)?.[i] ?? i
  }
  function parent(node: Primitive) {
    const group = node.parentId && lookup(node.parentId)
    return group ? first(group) : identity
  }
  function first(node: Primitive, occurrence?: string): Matrix {
    const levels = occurrence?.split('/')
    let matrix = identity
    let source: Primitive | undefined = node
    while (source) {
      const part = levels?.pop()
      const copies = placements(source)
      const requested = part?.startsWith(source.id + ':') ? Number(part.slice(source.id.length + 1)) : undefined
      const index = requested === undefined ? 0 : ids.get(source.id)?.indexOf(requested) ?? requested
      matrix = compose(copies[index] ?? copies.at(-1) ?? local(source), matrix)
      source = source.parentId ? lookup(source.parentId) : undefined
    }
    return matrix
  }
  function placements(node: Primitive): Matrix[] {
    const cached = cache.get(node.id)
    if (cached) return cached
    if (resolving.has(node.id)) return []
    resolving.add(node.id)
    const matrices = expand(node)
    resolving.delete(node.id)
    cache.set(node.id, matrices)
    return matrices
  }

  function expand(node: Primitive): Matrix[] {
    const base = local(node)
    if (node.type !== 'circle' || !node.repeat) return [base]
    const { repeat, center } = node
    const { start = 0, span = 360, rotation = 0, offset = 0, scale = 1 } = repeat
    function place(origin: Point, angle: number, mirror = false) {
      const position = project(origin, angle, offset)
      return compose(base, frame(center, position, angle + rotation, scale, mirror))
    }
    if (repeat.mode === 'points') {
      let points = repeat.fixed
      if (!points) {
        const host = repeat.hostId && lookup(repeat.hostId)
        if (!host) return []
        let ancestor: Primitive | undefined = host
        while (ancestor) {
          if (resolving.has(ancestor.id)) return []
          ancestor = ancestor.parentId ? lookup(ancestor.parentId) : undefined
        }
        points = pointPlacements(node, host, first(host), parent(node))
      }
      ids.set(node.id, points.map((point, i) => point.slot ?? i + 1))
      return points.map(point => place(point, point.angle + start))
    }
    const mirror = repeat.mode === 'mirror'
    const count = Math.max(1, Math.round(repeat.count)) * (mirror ? 2 : 1)
    const interval = span / (Math.abs(span) >= 360 || mirror ? count : Math.max(count - 1, 1))
    return Array.from({ length: Math.min(count, SCENE_LIMIT + 1) }, (_, i) => {
      const reflected = mirror && i % 2 === 1
      const angle = reflected ? 2 * start + (i - 1) * interval : start + i * interval
      return place(center, angle, reflected)
    })
  }
  return { first, placements, copyId }
}

export function matrixFor(doc: Artwork, id: string): Matrix {
  const nodes = new Map(evaluate(doc).map(n => [n.id, n]))
  const node = nodes.get(id)
  return node ? transforms(key => nodes.get(key)).first(node) : identity
}

export function scene(doc: Artwork, showGuides = true, time?: number): Scene {
  return instancesOf(evaluate(doc, time), showGuides)
}

export function instancesOf(sources: Primitive[], showGuides = true, includeHidden = false): Scene {
  const children = new Map<string | undefined, Primitive[]>()
  const nodes = new Map(sources.map(n => [n.id, n]))
  const { placements, copyId } = transforms(id => nodes.get(id))
  for (const node of nodes.values()) {
    const branch = children.get(node.parentId) ?? []
    branch.push(node)
    children.set(node.parentId, branch)
  }
  const instances: Scene = []
  function emit(parentId: string | undefined, parent: Matrix, prefix: string, inherited = 1) {
    for (const node of children.get(parentId) ?? []) {
      if (instances.truncated) return
      if ((!includeHidden && node.hidden) || (node.guide && !showGuides)) continue
      const copies = placements(node)
      for (const [i, placement] of copies.entries()) {
        if (instances.length >= SCENE_LIMIT) {
          instances.truncated = true
          return
        }
        const matrix = compose(parent, placement)
        const key = prefix + node.id + (node.type === 'circle' && node.repeat ? ':' + copyId(node, i) : '')
        const opacity = inherited * (frames.get(node)?.opacity ?? 1)
        instances.push({ node, matrix, key, opacity })
        if (node.type === 'circle' && node.kind === 'Group') emit(node.id, matrix, key + '/', opacity)
      }
    }
  }
  emit(undefined, identity, '')
  return instances
}
