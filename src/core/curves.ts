import type { CircleNode, Curve, Endpoint, LineNode, Point } from '../contracts'
import { polar, project } from './math'
import { xy } from './radial'

export function makePath(start: Endpoint, end: Endpoint): Curve {
  const dx = (end.x - start.x) / 3
  const dy = (end.y - start.y) / 3
  return {
    knots: [],
    out: { x: dx + dy / 2, y: dy - dx / 2 },
    in: { x: -dx - dy / 2, y: -dy + dx / 2 },
    extendStart: 0, extendEnd: 0,
  }
}

function add(a: Point, b: Point) {
  return { x: a.x + b.x, y: a.y + b.y }
}

function extension(origin: Point, handle: Point, neighbor: Point, length: number) {
  const angle = polar(origin, handle.x || handle.y ? add(origin, handle) : neighbor).angle
  return project(origin, angle, -length)
}

export function lineOutline(node: LineNode) {
  const { start, end, path } = node
  if (!path) return 'M' + xy(start) + 'L' + xy(end)
  const points = [
    { point: start, in: path.out, out: path.out },
    ...path.knots,
    { point: end, in: path.in, out: path.in },
  ]
  let d = path.extendStart
    ? 'M' + xy(extension(start, path.out, points[1].point, path.extendStart)) + 'L' + xy(start)
    : 'M' + xy(start)
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i]
    d += 'C' + xy(add(a.point, a.out)) + ' ' + xy(add(b.point, b.in)) + ' ' + xy(b.point)
  }
  if (path.extendEnd) d += 'L' + xy(extension(end, path.in, points.at(-2)!.point, path.extendEnd))
  return d
}

export function petalOutline(node: CircleNode) {
  const { center, radius, rotation = 0 } = node
  const leaf = node.kind === 'Leaf'
  const tip = project(center, rotation, radius)
  const left = node.left ?? radius * (leaf ? .25 : .4)
  const right = node.right ?? radius * (leaf ? .25 : .4)
  function handle(t: number, width: number) {
    return xy(project(project(center, rotation, t * radius), rotation + 90, width * 4/3))
  }
  const base = leaf ? .25 : .1
  const end = leaf ? .75 : .98
  return 'M' + xy(center) + 'C' + handle(base, -left) + ' ' + handle(end, -left) + ' ' + xy(tip)
    + 'C' + handle(end, right) + ' ' + handle(base, right) + ' ' + xy(center) + 'Z'
}
