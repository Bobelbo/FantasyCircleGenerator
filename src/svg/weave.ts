import type { Artwork, Instance, Point, Weave } from '../contracts'
import { outline, transformPoint } from '../core'
import { resolvePaint } from '../appearance'

export interface Stroke {
  key: string
  width: number
  paths: Point[][]
}
interface Segment {
  a: Point
  b: Point
  at: number
  length: number
  total: number
  closed: boolean
  stroke: Stroke
}

export interface Cut extends Point {
  angle: number
  length: number
  width: number
  self: boolean
}

function segments(stroke: Stroke) {
  const result: Segment[] = []
  let at = 0
  for (const points of stroke.paths) {
    if (points.length < 2) continue
    const first = points[0], last = points[points.length - 1]
    const closed = Math.hypot(first.x - last.x, first.y - last.y) < .001
    const start = result.length
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      if (length > 1e-8) result.push({ a, b, at, length, total: 0, closed, stroke })
      at += length
    }
    for (let i = start; i < result.length; i++) result[i].total = at
  }
  return result
}

function intersection(a: Segment, b: Segment) {
  const ax = a.b.x - a.a.x, ay = a.b.y - a.a.y
  const bx = b.b.x - b.a.x, by = b.b.y - b.a.y
  const det = ax * by - ay * bx
  const sine = det / (a.length * b.length)
  if (Math.abs(sine) < .015) return
  const dx = b.a.x - a.a.x, dy = b.a.y - a.a.y
  const t = (dx * by - dy * bx) / det
  const u = (dx * ay - dy * ax) / det
  if (t < 0 || t > 1 || u < 0 || u > 1) return
  const at = a.at + t * a.length, other = b.at + u * b.length
  if (!a.closed && Math.min(at, a.total - at) < .001) return
  if (!b.closed && Math.min(other, b.total - other) < .001) return
  return { a, b, at, other, sine, x: a.a.x + t * ax, y: a.a.y + t * ay }
}

// Traverse crossings in authored path order, independent of SVG paint order.
export function crossings(first: Stroke, second: Stroke, { rule, gap }: Weave) {
  const hits: NonNullable<ReturnType<typeof intersection>>[] = []
  const self = first === second
  const left = segments(first), right = self ? left : segments(second)
  const seen = new Set<string>()
  for (let i = 0; i < left.length; i++) {
    const a = left[i]
    for (let j = self ? i + 2 : 0; j < right.length; j++) {
      const b = right[j]
      if (self && a.closed && !i && j === left.length - 1) continue
      if (Math.min(a.a.x, a.b.x) > Math.max(b.a.x, b.b.x) ||
          Math.min(b.a.x, b.b.x) > Math.max(a.a.x, a.b.x) ||
          Math.min(a.a.y, a.b.y) > Math.max(b.a.y, b.b.y) ||
          Math.min(b.a.y, b.b.y) > Math.max(a.a.y, a.b.y)) continue
      const hit = intersection(a, b)
      if (!hit) continue
      const key = hit.x.toFixed(5) + ',' + hit.y.toFixed(5)
      if (seen.has(key)) continue
      seen.add(key)
      hits.push(hit)
    }
  }
  hits.sort((a,b) => a.at - b.at)
  const order = self ? hits.flatMap(h => [h.at, h.other]).sort((a,b) => a - b) : []
  return hits.map(({ a, b, at, sine, x, y }, i) => {
    const even = (self ? order.indexOf(at) : i) % 2 === 0
    const above = rule === 'over' || (rule === 'alternate' && even) || (rule === 'flip' && !even)
      || (rule === 'left' && sine < 0) || (rule === 'right' && sine > 0)
    const under = above ? b : a, over = above ? a : b
    const angle = Math.atan2(over.b.y - over.a.y, over.b.x - over.a.x) * 180 / Math.PI
    const width = over.stroke.width + 2 * gap
    const length = (width + under.stroke.width * 2) / Math.abs(sine)
    return { key: under.stroke.key, cut: { x, y, angle, width, length, self } }
  })
}

// Sampling browser paths is expensive. Repeated copies share their source
// outline, even when a parent changes their position or rotation.
const samples=new Map<string,Point[]>()
function curveSamples(piece:string) {
  const cached=samples.get(piece)
  if (cached) return cached
  const path=document.createElementNS('http://www.w3.org/2000/svg','path')
  path.setAttribute('d','M'+piece)
  const length=path.getTotalLength()
  const count=Math.min(1200,Math.max(32,Math.ceil(length/2)))
  const points=Array.from({length:count+1},(_,i)=>{
    const {x,y}=path.getPointAtLength(length*i/count)
    return {x,y}
  })
  if (samples.size>=64) samples.delete(samples.keys().next().value!)
  samples.set(piece,points)
  return points
}

function flatten(instance: Instance): Point[][] {
  const paths: Point[][] = []
  for (const piece of outline(instance.node).split('M').filter(Boolean)) {
    if (!/[ACQ]/i.test(piece)) {
      const coords = piece.match(/-?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi)?.map(Number) ?? []
      const points = []
      for (let i = 0; i + 1 < coords.length; i += 2) {
        points.push(transformPoint(instance.matrix, { x: coords[i], y: coords[i + 1] }))
      }
      if (points.length && /z/i.test(piece)) points.push(points[0])
      paths.push(points)
      continue
    }
    paths.push(curveSamples(piece).map(p=>transformPoint(instance.matrix,p)))
  }
  return paths
}

interface Mask {
  interiors: Instance[]
  cuts: Cut[]
}

export function masks(doc: Artwork, shapes: Instance[]) {
  const masks = new Map<string, Mask>()
  if (!doc.weaves?.length && !doc.nodes.some(n=>n.hideBelow)) return masks
  const nodes = new Map(doc.nodes.map(n => [n.id, n]))
  function mask(key: string) {
    const entry = masks.get(key) ?? { interiors: [], cuts: [] }
    masks.set(key, entry)
    return entry
  }
  const branches = new Map<string, Instance[]>()
  for (const instance of shapes) {
    if (instance.node.guide || instance.node.type === 'circle' && instance.node.kind === 'Group') continue
    let node = nodes.get(instance.node.id)
    while (node) {
      const list = branches.get(node.id) ?? []
      list.push(instance)
      branches.set(node.id, list)
      node = node.parentId ? nodes.get(node.parentId) : undefined
    }
  }
  doc.nodes.forEach((cover, i) => {
    if (!cover.hideBelow || !branches.has(cover.id)) return
    for (const below of doc.nodes.slice(0, i)) {
      if (below.parentId !== cover.parentId || cover.showThrough?.includes(below.id)) continue
      for (const item of branches.get(below.id) ?? []) {
        if (!cover.showThrough?.includes(item.node.id)) mask(item.key).interiors.push(...branches.get(cover.id)!)
      }
    }
  })
  const cache = new Map<string, Stroke>()
  function stroke(item: Instance) {
    const old = cache.get(item.key)
    if (old) return old
    const scale = item.node.lockWidth ? 1 : Math.hypot(item.matrix[0], item.matrix[1])
    const width = resolvePaint(doc, item.node).width * scale
    const entry = { key: item.key, paths: flatten(item), width }
    cache.set(item.key, entry)
    return entry
  }
  for (const weave of doc.weaves ?? []) {
    if (weave.rule === 'joined') continue
    const items = weave.ids.flatMap(id => branches.get(id) ?? [])
    items.forEach((a, i) => {
      for (let j = weave.ids.length === 1 ? i : i + 1; j < items.length; j++) {
        const b = items[j]
        if (weave.ids.length > 1 && weave.ids.some(id => {
          const branch = branches.get(id)
          return branch?.includes(a) && branch.includes(b)
        })) continue
        for (const { key, cut } of crossings(stroke(a), stroke(b), weave)) mask(key).cuts.push(cut)
      }
    })
  }
  return masks
}
