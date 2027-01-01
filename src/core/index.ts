import { animate } from './motion'
import type { Anchor, Artwork, Instance, CircleNode, Endpoint, Point, Primitive, Shape, SnapPoint } from '../contracts'

import { pointPlacements, instancesOf, local, transforms, identity, transformPoint, inversePoint } from './scene'
export { SCENE_LIMIT, pointPlacements, repeatPoints, scene, transformPoint, inversePoint, matrixFor } from './scene'
import { lineOutline, petalOutline } from './curves'
export { makePath } from './curves'
import { project, rotatePoint, snap } from './math'
import { circleAnchors, radialOutline } from './radial'
export { project, polar, rotatePoint } from './math'
export { makeRadial } from './radial'

export function outline(node: Primitive): string {
  if (node.type === 'line') return lineOutline(node)
  if (node.kind === 'Petal' || node.kind === 'Leaf') return petalOutline(node)
  return radialOutline(node)
}

function references(node: Shape): Anchor[] {
  const links = node.type === 'circle'
    ? [node.center.anchor, node.radiusAnchor]
    : [node.start.anchor, node.end.anchor, ...(node.path?.knots.map(k => k.point.anchor) ?? [])]
  return links.filter((anchor): anchor is Anchor => !!anchor)
}

export function canAttach(doc: Artwork, nodeId: string, anchor: Anchor): boolean {
  const nodes = new Map(doc.nodes.map(node => [node.id, node]))
  const host = nodes.get(anchor.hostId)
  if (!host || !Number.isInteger(anchor.index) || anchor.index < 0) return false
  if (host.type === 'line' && anchor.index > 2 + (host.path?.knots.length ?? 0)) return false
  if (host.type === 'circle' && host.polygon && anchor.index > 360 &&
      (anchor.index <= 1000 || anchor.index > 1360)) return false

  // A newly drawn shape can be snapped before it enters the document.
  const pending = [host]
  const visited = new Set<string>()
  while (pending.length) {
    const current = pending.pop()!
    if (current.id === nodeId) return false
    if (visited.has(current.id)) continue
    visited.add(current.id)
    const group = current.parentId && nodes.get(current.parentId)
    if (group) pending.push(group)
    if (current.type === 'circle' && current.repeat?.hostId && !current.repeat.fixed) {
      const target = nodes.get(current.repeat.hostId)
      if (target) pending.push(target)
    }
    for (const link of references(current)) {
      const parent = nodes.get(link.hostId)
      if (!parent) return false
      pending.push(parent)
    }
  }
  return true
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

export function snapPoints(node: Primitive): SnapPoint[] {
  if (node.type === 'circle') return node.anchors
  return [
    snap(node.id, 0, midpoint(node.start, node.end)),
    snap(node.id, 1, node.start),
    snap(node.id, 2, node.end),
    ...(node.path?.knots.map((k, i) => snap(node.id, i + 3, k.point)) ?? []),
  ]
}

// Vertices and midpoints have independent last slots and fallback conflicts.
function lastIndex(host: Shape, index: number): number {
  if (host.type === 'line') return index <= 2 ? index : 2 + (host.path?.knots.length ?? 0)
  if (host.kind === 'Symbol') return 2
  return index > 3000 ? index : index > 2000 ? 2000 + host.count :
    index > 1000 ? 1000 + host.count * (host.kind === 'Star' && (host.step ?? 1) === 1 ? 2 : 1) : host.count
}

// Missing rim numbers and occurrence numbers compete for the same final slot.
// Keep the authored numbers on disk and derive the temporary address per frame.
function fallbacks(doc: Artwork) {
  const hosts = new Map(doc.nodes.map(node => [node.id, node]))
  const slots = new Map<string, Anchor[]>()
  const blocked = new Set<Anchor>()
  const temporary = new Map<Anchor, string>()
  const pointSlots = new Map<string, number[]>()

  function source(node: Shape): Primitive {
    return node.type === 'line' ? node : { ...node, anchors: circleAnchors(node) }
  }

  function copySlot(group: CircleNode, requested: number) {
    const repeat = group.repeat
    if (!repeat) return undefined
    if (repeat.mode !== 'points') {
      const count = Math.max(1, Math.round(repeat.count)) * (repeat.mode === 'mirror' ? 2 : 1)
      return Math.min(requested, count - 1)
    }
    let ids = pointSlots.get(group.id)
    if (!ids) {
      const host = repeat.hostId && hosts.get(repeat.hostId)
      const points = repeat.fixed ?? (host ? pointPlacements(source(group), source(host), identity, identity) : [])
      ids = points.map((point, i) => point.slot ?? i + 1)
      pointSlots.set(group.id, ids)
    }
    return ids.includes(requested) ? requested : ids.at(-1)
  }

  for (const link of doc.nodes.flatMap(references)) {
    const host = hosts.get(link.hostId)
    if (!host) continue
    const last = lastIndex(host,link.index)
    if (host.type === 'line' && link.index > 2 && last === 2) {
      blocked.add(link)
      continue
    }
    const occurrence = link.occurrence?.split('/').map(part => {
      const colon = part.lastIndexOf(':')
      if (colon < 0) return part
      const group = hosts.get(part.slice(0, colon))
      if (group?.type !== 'circle' || !group.repeat) return part
      const slot = copySlot(group, Number(part.slice(colon + 1)))
      if (slot === undefined) blocked.add(link)
      return group.id + ':' + slot
    }).join('/')
    if (occurrence && occurrence !== link.occurrence) temporary.set(link, occurrence)
    if (!link.occurrence && link.index < last) continue
    const key = host.id + ':' + (occurrence ?? '') + ':' + Math.min(last, link.index)
    const group = slots.get(key) ?? []
    group.push(link)
    slots.set(key, group)
  }
  for (const group of slots.values()) {
    if (group.length < 2) continue
    for (const link of group) {
      const host = hosts.get(link.hostId)
      if (temporary.has(link) || (host && link.index > lastIndex(host, link.index))) blocked.add(link)
    }
  }
  return { blocked, temporary }
}

function target(host: Primitive, index: number): Point {
  if (host.type === 'line') {
    const point = snapPoints(host)[Math.min(index,lastIndex(host,index))]
    if (!point) throw new Error('Invalid anchor on ' + host.id)
    return point
  }
  const slot = Math.min(index, lastIndex(host, index))
  const point = host.anchors.find(p => p.anchor.index === slot)
    ?? host.anchors.filter(p => Math.floor((p.anchor.index - 1) / 1000) === Math.floor((index - 1) / 1000)).at(-1)
    ?? host.center
  if (!point) throw new Error('Invalid anchor on ' + host.id)
  return point
}

export function setCount(doc: Artwork, id: string, count: number): Artwork {
  const host = doc.nodes.find(node => node.id === id)
  if (host?.type !== 'circle') return doc
  if (!Number.isSafeInteger(count) || count < (host.polygon || host.kind === 'Star' ? 3 : 1) || (host.polygon && count > 360)) {
    throw new RangeError('Invalid rim count')
  }
  return preserveOccurrences(doc, {
    ...doc,
    nodes: doc.nodes.map(node => node === host ? { ...node, count } : node),
  })
}

export function preserveOccurrences(doc: Artwork, updated: Artwork): Artwork {
  if (doc === updated) return updated
  const { blocked } = fallbacks(updated)
  if (!blocked.size && !updated.nodes.some(node => references(node).some(anchor => anchor.dormant))) return updated
  const previous = fallbacks(doc)
  const originals = new Map(doc.nodes.map(node => [node.id, node]))
  const sources = new Map(evaluate(doc).map(node => [node.id, node]))
  const { first } = transforms(key => sources.get(key))

  function preserve(node: Shape, anchor: Anchor, offset?: Point): Anchor {
    const link = { ...anchor }
    delete link.dormant
    if (!blocked.has(anchor)) return link
    const owner = originals.get(node.id)
    const prior = owner && references(owner).find(a => a.hostId === anchor.hostId &&
      a.index === anchor.index && a.occurrence === anchor.occurrence)
    if (prior && previous.blocked.has(prior) && prior.dormant) return { ...link, dormant: prior.dormant }
    const host = sources.get(anchor.hostId)
    if (!host) return anchor
    const parent = node.parentId && sources.get(node.parentId)
    const occurrence = prior && previous.temporary.get(prior) || anchor.occurrence
    const world = transformPoint(first(host, occurrence), target(host, anchor.index))
    const point = parent ? inversePoint(first(parent), world) : world
    link.dormant = { x: point.x + (offset?.x ?? 0), y: point.y + (offset?.y ?? 0) }
    return link
  }

  function preserveEndpoint(node: Shape, point: Endpoint): Endpoint {
    if (!point.anchor) return point
    return { ...point, anchor: preserve(node, point.anchor, point) }
  }

  const nodes = updated.nodes.map(node => {
    if (!references(node).some(a => blocked.has(a) || a.dormant)) return node
    if (node.type === 'line') {
      const next = { ...node, start: preserveEndpoint(node, node.start), end: preserveEndpoint(node, node.end) }
      if (node.path) next.path = {
        ...node.path, knots: node.path.knots.map(k => ({ ...k, point: preserveEndpoint(node, k.point) })),
      }
      return next
    }
    const next = { ...node, center: preserveEndpoint(node, node.center) }
    if (node.radiusAnchor) next.radiusAnchor = preserve(node, node.radiusAnchor)
    return next
  })
  return { ...updated, nodes }
}

export function evaluate(doc: Artwork, time?: number, showGuides = true): Primitive[] {
  const { blocked, temporary } = fallbacks(doc)
  const nodes = new Map(doc.nodes.map(node => [node.id, node]))
  const resolved = new Map<string, Primitive>()
  const visiting = new Set<string>()

  const { first } = transforms(id => {
    const node = nodes.get(id)
    return node && visit(node)
  })
  function parentMatrix(node: Shape) {
    const parent = node.parentId && nodes.get(node.parentId)
    return parent ? first(visit(parent)) : identity
  }

  function resolveAnchor(node: Shape, anchor: Anchor, offset?: Point): Point {
    const host = nodes.get(anchor.hostId)
    if (!host) throw new Error('Missing anchor host ' + anchor.hostId)
    const primitive = visit(host)
    if (blocked.has(anchor) && anchor.dormant) return { ...anchor.dormant }
    let point = transformPoint(local(primitive), target(primitive, anchor.index))
    if (host.parentId !== node.parentId) {
      point = inversePoint(parentMatrix(node), transformPoint(first(primitive, temporary.get(anchor) ?? anchor.occurrence), target(primitive, anchor.index)))
    }
    return { x: point.x + (offset?.x ?? 0), y: point.y + (offset?.y ?? 0) }
  }

  function absolute(node: Shape, point: Endpoint): Point {
    return point.anchor ? resolveAnchor(node, point.anchor, point) : { x: point.x, y: point.y }
  }

  function resolve(node: Shape): Primitive {
    if (node.type === 'line') {
      const start = absolute(node, node.start)
      const end = node.direction
        ? project(start, node.direction.angle, node.direction.length)
        : rotatePoint(absolute(node, node.end), start, node.rotation ?? 0)
      if (!node.path) return { ...node, start, end }
      const knots = node.path.knots.map(k => ({ ...k, point: absolute(node, k.point) }))
      return { ...node, start, end, path: { ...node.path, knots } }
    }
    const center = absolute(node, node.center)
    let radius = node.radius
    if (node.radiusAnchor) {
      const point = resolveAnchor(node, node.radiusAnchor)
      radius = Math.hypot(point.x - center.x, point.y - center.y)
    }
    return { ...node, center, radius, anchors: circleAnchors({ ...node, center, radius }) }
  }

  function visit(node: Shape): Primitive {
    const cached = resolved.get(node.id)
    if (cached) return cached
    if (visiting.has(node.id)) throw new Error('Dependency cycle at ' + node.id)
    visiting.add(node.id)
    const primitive = resolve(node)
    if (time !== undefined && node.motion) {
      const parent = node.parentId && nodes.get(node.parentId)
      animate(primitive,time,parent ? visit(parent) : undefined)
    }
    visiting.delete(node.id)
    resolved.set(node.id, primitive)
    return primitive
  }

  for (const source of doc.nodes) {
    const seen = new Set<string>()
    let node: Shape | undefined = source
    while (node?.parentId) {
      if (seen.has(node.id)) throw new Error('Hierarchy cycle')
      seen.add(node.id)
      node = nodes.get(node.parentId)
    }
  }
  return doc.nodes.map(visit).filter(node => showGuides || !node.guide)
}

export function anchors(doc: Artwork): SnapPoint[] {
  return instanceAnchors(instancesOf(evaluate(doc), true, true))
}

export function instanceAnchors(instances: Instance[]): SnapPoint[] {
  return instances.flatMap(({ node, matrix, key }) => {
    const repeated = /:\d+(?:\/|$)/.test(key)
    return snapPoints(node).map(point => ({
      ...transformPoint(matrix, point),
      anchor: repeated ? { ...point.anchor, occurrence: key } : point.anchor,
    }))
  })
}
