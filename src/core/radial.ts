import { symbolMetrics } from "./symbol"
import type { CircleNode, Point, Primitive, RadialKind, SnapPoint } from '../contracts'
import { project, snap } from './math'

type Radial = Extract<Primitive, { type: 'circle' }>

export function makeRadial(kind: RadialKind): Partial<CircleNode> {
  const defaults: Record<RadialKind, Partial<CircleNode>> = {
    Arc: { count: 5, span: 120 }, Star: { count: 5, step: 1 },
    Spiral: { count: 12, turns: 3 }, Dot: { count: 1 },
    Petal: { count: 1 }, Leaf: { count: 1 }, Symbol: { count: 1, text: { message: '✧', mode: 'spread', size: 36 } },
    Band: { count: 12, text: { message: 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ', size: 24, mode: 'spread' } },
    Group: { count: 1 },
  }
  return { kind, ...defaults[kind] }
}

function crossing(a: Point, b: Point, c: Point, d: Point) {
  const dx = b.x - a.x, dy = b.y - a.y
  const ex = d.x - c.x, ey = d.y - c.y
  const determinant = dx * ey - dy * ex
  if (!determinant) return
  const t = ((c.x - a.x) * ey - (c.y - a.y) * ex) / determinant
  const u = ((c.x - a.x) * dy - (c.y - a.y) * dx) / determinant
  if (Math.min(t, u) > 1e-8 && Math.max(t, u) < 1 - 1e-8) {
    return { x: a.x + dx * t, y: a.y + dy * t }
  }
}

function starStep(node: CircleNode) {
  return Math.max(1, Math.min(Math.floor(node.count / 2), Math.round(node.step ?? 1)))
}

function starEdges(node: CircleNode, tips: Point[]) {
  const step = starStep(node)
  if (step === 1) {
    const inner = tips.map((_, i) => project(node.center,
      (node.rotation ?? 0) + 360 * (i + .5) / node.count, node.inner ?? node.radius * .46))
    const corners = tips.flatMap((tip, i) => [tip, inner[i]])
    return { inner, edges: corners.map((p, i) => [p, corners[(i + 1) % corners.length]]) }
  }
  const edges = tips.map((p, i) => [p, tips[(i + step) % tips.length]])
  const intersections: Point[] = []
  const seen = new Set<string>()
  edges.forEach(([a,b], i) => {
    for (let j = i + 1; j < edges.length; j++) {
      const p = crossing(a, b, edges[j][0], edges[j][1])
      if (!p) continue
      const key = p.x.toFixed(7) + ',' + p.y.toFixed(7)
      if (seen.has(key)) continue
      seen.add(key)
      intersections.push(p)
    }
  })
  return { intersections, edges }
}

export function circleAnchors(node: CircleNode): SnapPoint[] {
  const anchors = [snap(node.id, 0, node.center)]
  if (node.kind === 'Group') return anchors
  const rotation = node.rotation ?? 0
  if (node.kind === 'Symbol') {
    const halfSize = (node.text?.size ?? 24) * symbolMetrics(node).height / 2
    anchors.push(snap(node.id, 1, project(node.center, rotation, halfSize)),
      snap(node.id, 2, project(node.center, rotation + 180, halfSize)))
    return anchors
  }
  const count = ['Petal','Leaf'].includes(node.kind ?? '') ? 1 : node.count
  const span = node.span ?? (node.kind === 'Arc' ? 120 : 360)
  const tips = Array.from({ length: count }, (_, i) => {
    if (node.kind === 'Spiral') {
      const t = (i + 1) / count
      return project(node.center, rotation + 360 * t * (node.turns ?? 3), node.radius * t)
    }
    const delta = node.kind === 'Arc' && Math.abs(span) < 360
      ? span / Math.max(1, count - 1) : 360 * Math.sign(span || 1) / count
    return project(node.center, rotation + i * delta, node.radius)
  })
  function append(points: Point[], base: number) {
    points.forEach((p, i) => anchors.push(snap(node.id, base + i + 1, p)))
  }
  append(tips, 0)
  if (node.polygon) {
    const distance = node.radius * Math.cos(Math.PI / count) + (node.bend ?? 0)
    append(tips.map((_, i) => project(node.center, rotation + 360 * (i + .5) / count, distance)), 1000)
  } else if (node.kind === 'Star') {
    const star = starEdges(node, tips)
    append(star.edges.map(([a,b]) => ({ x: (a.x + b.x)/2, y: (a.y + b.y)/2 })), 1000)
    append(star.inner ?? [], 2000)
    append(star.intersections ?? [], 3000)
  }
  return anchors
}

export function xy(point: Point) {
  return point.x + ' ' + point.y
}

function polygon(node: Radial) {
  const tips = node.anchors.slice(1, node.count + 1)
  const hidden = new Set(node.hiddenEdges?.filter(edge => edge <= node.count))
  const bend = node.bend ?? 0
  const edges = tips.map((a, i) => {
    const b = tips[(i + 1) % tips.length]
    const mid = node.anchors[node.count + 1 + i]
    const control = { x: 2 * mid.x - (a.x + b.x)/2, y: 2 * mid.y - (a.y + b.y)/2 }
    const cut = Math.min(.48, (node.rounding ?? 0) / (2 * Math.hypot(a.x - control.x, a.y - control.y) || 1))
    const t = hidden.has(i || tips.length) ? 0 : cut
    const u = hidden.has((i + 1) % tips.length + 1) ? 1 : 1 - cut
    function at(v: number, w: number) {
      const left = (1-v)*(1-w), right = v*w, middle = 1 - left - right
      return {
        x: a.x * left + control.x * middle + b.x * right,
        y: a.y * left + control.y * middle + b.y * right,
      }
    }
    return { start: at(t,t), end: at(u,u), control: at(t,u), corner: a }
  })
  let d = ''
  const first = hidden.values().next().value ?? 0
  for (let i = 0; i < tips.length; i++) {
    const index = (i + first) % tips.length
    if (hidden.has(index + 1)) continue
    const edge = edges[index]
    if (!i || hidden.has(index || tips.length)) d += 'M' + xy(edge.start)
    else if (node.rounding) d += 'Q' + xy(edge.corner) + ' ' + xy(edge.start)
    d += bend ? 'Q' + xy(edge.control) + ' ' + xy(edge.end) : 'L' + xy(edge.end)
  }
  if (!hidden.size) {
    if (node.rounding) d += 'Q' + xy(tips[0]) + ' ' + xy(edges[0].start)
    d += 'Z'
  }
  return d
}

function arc(center: Point, radius: number, rotation: number, span: number) {
  const start = project(center, rotation, radius)
  const sweep = span >= 0 ? 1 : 0
  const command = 'A' + radius + ' ' + radius + ' 0 '
  if (Math.abs(span) >= 360) {
    const half = command + '0 ' + sweep + ' '
    return 'M' + xy(start) + half + xy(project(center, rotation + 180, radius)) + half + xy(start) + 'Z'
  }
  return 'M' + xy(start) + command + Number(Math.abs(span) > 180) + ' ' + sweep + ' ' + xy(project(center, rotation + span, radius))
}

export function radialOutline(node: Radial) {
  const { center, radius, rotation = 0, count } = node
  if (node.polygon) return polygon(node)
  switch (node.kind) {
    case 'Group': case 'Symbol': case 'Band': return ''
    case 'Arc': return arc(center, radius, rotation, node.span ?? 120)
    case 'Star': {
      const step = starStep(node)
      const tips = node.anchors.slice(1, count + 1)
      if (step === 1) {
        const inner = node.anchors.slice(1 + 3 * count)
        return 'M' + tips.flatMap((p,i) => [xy(p), xy(inner[i])]).join('L') + 'Z'
      }
      const used = new Set<number>()
      let d = ''
      for (let i = 0; i < count; i++) {
        if (used.has(i)) continue
        let j = i
        do {
          d += (j === i ? 'M' : 'L') + xy(tips[j])
          used.add(j)
          j = (j + step) % count
        } while (j !== i)
        d += 'Z'
      }
      return d
    }
    case 'Spiral': {
      const turns = node.turns ?? 3
      const samples = Math.max(16, Math.min(24000, Math.ceil(Math.abs(turns) * 96)))
      let d = 'M' + xy(center)
      for (let i = 1; i <= samples; i++) {
        d += 'L' + xy(project(center, rotation + turns * 360 * i / samples, radius * i / samples))
      }
      return d
    }
    default: return arc(center, radius, rotation, 360)
  }
}
