import type { Artwork, Effect, Point, Primitive, Shape } from '../contracts'
import { project } from './math'

export const effects = ['Spin','Orbit','Pulse','Flash'] as const
export function initial(name: typeof effects[number]): Effect {
  return { seconds: name === 'Orbit' ? 8 : name === 'Spin' ? 4 : 2, phase: 0,
    low: name === 'Pulse' ? 80 : 0, high: name === 'Pulse' ? 120 : 100, smoothing: 100 }
}

function cycle(effect: Effect, time: number) {
  const t = time / effect.seconds + effect.phase / 360
  return t - Math.floor(t)
}
function turn(effect: Effect | undefined, time: number) {
  return effect ? cycle(effect, time) * (effect.reverse ? -360 : 360) : 0
}
export function amplitude(e: Effect, t: number, flash = false) {
  const wave = Math.cos(2 * Math.PI * cycle(e, t))
  const value = !flash ? -wave : e.smoothing === 0 ? (wave >= 0 ? 1 : -1)
    : Math.min(1, Math.max(-1, wave * 100 / e.smoothing))
  return e.low + (e.high - e.low) * (1 + value) / 2
}
export const frames = new WeakMap<Primitive, {
  spin: number, orbit: number, pivot: Point, scale: number, opacity: number, offset?: Point
}>()
export function animate(node: Primitive, time: number, parent?: Primitive) {
  const m = node.motion
  if (!m) return
  const pulse = m.Pulse
  const target = pulse?.target ?? 'scale'
  const value = pulse ? amplitude(pulse, time) : 100
  const flash = m.Flash ? amplitude(m.Flash, time, true) / 100 : 1
  frames.set(node, {
    spin: turn(m.Spin, time) + (target === 'rotation' ? value : 0),
    orbit: turn(m.Orbit, time),
    pivot: parent?.type === 'circle' ? parent.center : {x:0,y:0},
    offset: target === 'offset' ? project({x:0,y:0}, pulse?.bearing ?? 0, value) : undefined,
    scale: target === 'scale' ? value / 100 : 1,
    opacity: flash * (target === 'opacity' ? value / 100 : 1),
  })
}

export function activeEffects(doc: Artwork) {
  return doc.nodes.flatMap(node => Object.values(node.motion ?? {}).map(effect => ({ node, effect })))
}
export function synchronized(doc: Artwork, seconds: number): Artwork {
  return { ...doc, nodes: doc.nodes.map(node => !node.motion ? node : { ...node,
    motion: Object.fromEntries(Object.entries(node.motion).map(([key,e]) =>
      [key,{ ...e, seconds: seconds / Math.max(1, Math.round(seconds / e.seconds)) }])) }) }
}

// A shared moving ancestor preserves crossings. Independent motion can change their order.
export function playbackDoc(doc: Artwork): Artwork {
  if (!doc.weaves?.length) return doc
  const nodes = new Map(doc.nodes.map(n => [n.id,n]))
  const moving = (n: Shape) => n.motion?.Spin || n.motion?.Orbit ||
    (n.motion?.Pulse && n.motion.Pulse.target !== 'opacity')
  function chain(node?: Shape, seen = new Set<string>()): Set<string> {
    const result = new Set<string>()
    if (!node || seen.has(node.id)) return result
    seen.add(node.id)
    if (moving(node)) result.add(node.id)
    const links = node.type === 'circle' ? [node.center.anchor, node.radiusAnchor] :
      [node.start.anchor, node.end.anchor,...(node.path?.knots.map(k=>k.point.anchor) ?? [])]
    for (const id of [node.parentId,...links.map(a=>a?.hostId),node.type === 'circle' ? node.repeat?.hostId : undefined])
      if (id) for (const k of chain(nodes.get(id),seen)) result.add(k)
    return result
  }
  function branchMoves(node: Shape | undefined, shared: Set<string>, self: boolean): boolean {
    if (!node) return false
    if ([...chain(node)].some(id=>!shared.has(id) && !(self && id===node.id))) return true
    if (node.type!=='circle' || node.kind!=='Group') return false
    const inherited = new Set([...shared,...chain(node)])
    return doc.nodes.some(child=>child.parentId===node.id && branchMoves(child,inherited,false))
  }
  const weaves = doc.weaves.filter(rule => {
    const members = rule.ids.map(id => nodes.get(id))
    const shared = chain(nodes.get(members[0]?.parentId ?? ''))
    return members.every(n => !branchMoves(n,shared,members.length===1))
  })
  return weaves.length === doc.weaves.length ? doc : { ...doc, weaves }
}
