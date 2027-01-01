import type { Artwork, CircleNode, Endpoint, Point, Shape, Repeat, Primitive } from '../contracts'
import { evaluate, polar, project, rotatePoint, matrixFor, transformPoint, inversePoint, canAttach } from '../core'
import { commit, useSession } from './session'
import { identity, pointPlacements } from '../core/scene'
import { resolvePaint } from '../appearance'

const origin = { x: 0, y: 0 }
function active() {
  const { active, tabs } = useSession.getState()
  return tabs[active]
}
function folder(n?: Shape): n is CircleNode & {kind: 'Group'} {
  return n?.type === 'circle' && n.kind === 'Group'
}
function pivot(n: Shape) {
  return n.type === 'circle' ? n.center : n.start
}
function roots(doc: Artwork, ids: string[]) {
  const selected = new Set(ids)
  const map = new Map(doc.nodes.map(n => [n.id,n]))
  return doc.nodes.filter(n => {
    if (!selected.has(n.id)) return false
    let parent = n.parentId
    while (parent) {
      if (selected.has(parent)) return false
      parent = map.get(parent)?.parentId
    }
    return true
  })
}
function subtree(doc: Artwork, ids: string[]) {
  const result = new Set(ids)
  let size = -1
  while (size !== result.size) {
    size = result.size
    for (const n of doc.nodes) if (n.parentId && result.has(n.parentId)) result.add(n.id)
  }
  return result
}
function average(points: Point[]) {
  if (!points.length) return origin
  return { x: points.reduce((s,p) => s + p.x,0) / points.length, y: points.reduce((s,p) => s + p.y,0) / points.length }
}
function endpoints(n: Shape): Endpoint[] {
  return n.type === 'circle' ? [n.center] : [n.start,n.end,...(n.path?.knots.map(k => k.point) ?? [])]
}
function uses(n: Shape, ids: Set<string>) {
  return endpoints(n).some(p => p.anchor && ids.has(p.anchor.hostId)) ||
    (n.type === 'circle' && ((n.radiusAnchor && ids.has(n.radiusAnchor.hostId)) || (n.repeat?.hostId && ids.has(n.repeat.hostId))))
}

export function group(mode?: Repeat['mode']) {
  const { doc, selection } = active()
  const items = roots(doc, selection)
  if (!items.length && mode) return
  const parentId = items[0]?.parentId
  if (items.some(n => n.parentId !== parentId)) {
    useSession.setState({notice:'Choose layers under the same parent to group them.'})
    return
  }
  const ids = new Set(items.map(n => n.id))
  const points = evaluate(doc).filter(n => ids.has(n.id)).map(pivot)
  const center = mode === 'around' || mode === 'mirror' ? origin : average(points)
  const branch = subtree(doc,[...ids])
  const validHost = (id?: string) => id && !branch.has(id) && items.every(n => canAttach(doc,n.id,{hostId:id,index:0}))
  const startHost = items[0] && pivot(items[0]).anchor?.hostId
  const hostId = mode !== 'points' ? undefined : validHost(startHost) ? startHost : doc.nodes.find(n => n.type === 'circle' && !folder(n) && validHost(n.id))?.id
  if (mode === 'points' && !hostId) {
    useSession.setState({notice:'Create a separate host with snap points before repeating this selection.'})
    return
  }
  const name = mode === 'mirror' ? 'Mirror' : mode ? 'Repeat' : 'Group'
  const group: CircleNode = {
    id: crypto.randomUUID(), name: name + ' ' + (1 + doc.nodes.filter(n => n.name.startsWith(name + ' ')).length),
    type:'circle', kind:'Group', center: {x:center.x,y:center.y}, count:1, radius:0, guide:false, parentId,
    repeat: mode ? { mode, count: mode === 'mirror' ? 1 : 6, span:360, ...(mode === 'points' ? { hostId, points:'tips' } : {}) } : undefined,
  }
  const nodes = doc.nodes.map(n => ids.has(n.id) ? { ...n, parentId: group.id } : n)
  nodes.splice(items.length ? doc.nodes.indexOf(items.at(-1)!) + 1 : nodes.length,0,group)
  commit({ ...doc, nodes },group.id)
}

export function toggleLayer(id: string, key: 'hidden'|'collapsed') {
  const {doc, selection} = active()
  commit({ ...doc, nodes: doc.nodes.map(n => n.id === id ? { ...n, [key]: !n[key] } : n) },selection)
}

// Change frames when dragging between branches. Links still resolve in the new parent.
export function reparent(doc: Artwork, moving: Shape, parentId?: string): Shape {
  if (parentId === moving.parentId) return moving
  const before = moving.parentId ? matrixFor(doc,moving.parentId) : identity
  const after = parentId ? matrixFor(doc,parentId) : identity
  const point = (p: Point) => inversePoint(after,transformPoint(before,p))
  const vector = (p: Point) => minus(point(p),point(origin))
  const {angle, length} = polar(origin,vector({x:0,y:-1}))
  const n = structuredClone(moving)
  n.parentId = parentId
  const endpoint = (p: Endpoint): Endpoint => p.anchor ? {...vector(p),anchor:p.anchor} : point(p)
  if (n.type === 'circle') {
    if (folder(n)) n.shift = minus(point(plus(n.center,n.shift ?? origin)),n.center)
    else n.center = endpoint(n.center)
    n.rotation = ((n.rotation ?? 0) + angle) % 360
    n.scale = (n.scale ?? 1) * length
  } else {
    n.start = endpoint(n.start)
    n.end = endpoint(n.end)
    if (n.direction) n.direction = {angle:n.direction.angle + angle,length:n.direction.length * length}
    if (n.path) {
      n.path.in = vector(n.path.in)
      n.path.out = vector(n.path.out)
      n.path.knots = n.path.knots.map(k => ({...k,point:endpoint(k.point),in:vector(k.in),out:vector(k.out)}))
      if (n.path.extendStart) n.path.extendStart *= length
      if (n.path.extendEnd) n.path.extendEnd *= length
    }
  }
  return n
}

export function moveLayer(id: string, targetId: string | undefined, where: 'above'|'below'|'inside') {
  const {doc} = active()
  const moving = doc.nodes.find(n => n.id === id)
  const target = doc.nodes.find(n => n.id === targetId)
  if (!moving || (targetId && subtree(doc,[id]).has(targetId))) return
  const parentId = where === 'inside' && folder(target) ? target.id : target?.parentId
  if (parentId && !canAttach(doc,id,{hostId:parentId,index:0})) return
  const placed = reparent(doc,moving,parentId)
  const nodes = doc.nodes.filter(n => n.id !== id)
  if (target && where === 'inside') nodes[nodes.indexOf(target)] = {...target,collapsed:false}
  const index = target ? nodes.findIndex(n => n.id === target.id) : 0
  nodes.splice(index + (where === 'above' ? 1 : 0),0,placed)
  commit({...doc,nodes},id)
}

function plus(p: Point, delta: Point) { return {x:p.x+delta.x,y:p.y+delta.y} }
function minus(p: Point, delta: Point) { return {x:p.x-delta.x,y:p.y-delta.y} }
function scaled(p: Point, scale: number) { return {x:p.x*scale,y:p.y*scale} }

export function transformed(doc: Artwork, ids: string[], angle: number, scale: number, distance=0, bearing=0, center?: Point): Artwork {
  if (!Number.isFinite(scale) || scale <= 0) return doc
  const top = roots(doc,ids)
  const selected = new Set(top.map(n => n.id))
  const all = subtree(doc,[...selected])
  const resolved = evaluate(doc)
  const at = center ?? average(resolved.filter(n => selected.has(n.id)).map(pivot))
  const delta = project(origin,bearing,distance)
  const vector = (p: Point) => scaled(rotatePoint(p,origin,angle),scale)
  const map = (p: Point) => plus(plus(at,vector(minus(p,at))),delta)
  const nodes = doc.nodes.map((original,i) => {
    if (!selected.has(original.id)) return original
    const n = structuredClone(original)
    const shape = resolved[i]
    const move = (p: Endpoint, world: Point): Endpoint => {
      const next = p.anchor && all.has(p.anchor.hostId) ? vector(p) : plus(p,minus(map(world),world))
      return { ...next, anchor:p.anchor }
    }
    if (n.type === 'circle' && shape.type === 'circle') {
      if (folder(n)) {
        const start = plus(shape.center,n.shift ?? origin)
        n.shift = minus(map(start),shape.center)
      } else if (!n.pinned) n.center = move(n.center,shape.center)
      n.rotation = (n.rotation ?? 0) + angle
      n.scale = (n.scale ?? 1) * scale
    } else if (n.type === 'line' && shape.type === 'line') {
      if (!n.pinned) n.start = move(n.start,shape.start)
      if (n.direction) n.direction = {angle:n.direction.angle+angle,length:n.direction.length*scale}
      else n.end = move(n.end,rotatePoint(shape.end,shape.start,-(n.rotation ?? 0)))
      if (n.path) {
        n.path.in = vector(n.path.in)
        n.path.out = vector(n.path.out)
        n.path.knots.forEach((k,j) => {
          k.point = move(k.point,shape.path!.knots[j].point)
          k.in = vector(k.in)
          k.out = vector(k.out)
        })
      }
    }
    return n
  })
  return {...doc,nodes}
}
export function transformSelection(angle:number, scale:number, distance=0,bearing=0) {
  const {doc,selection} = active()
  if (selection.length) commit(transformed(doc,selection,angle,scale,distance,bearing),selection)
}

export function ungroup() {
  const {doc,selection} = active()
  let next = doc
  const selected: string[] = []
  for (const item of roots(doc,selection).filter(folder)) {
    const children = next.nodes.filter(n => n.parentId === item.id).map(n => n.id)
    const geometry = evaluate(next)
    const source = next
    next = {...source, nodes: source.nodes.map((n,i) => {
      const result = children.includes(n.id) ? reparent(source,n,item.parentId) : structuredClone(n)
      if (uses(result,new Set([item.id]))) detach(result,geometry[i],new Set([item.id]),source)
      return result
    }),weaves:source.weaves?.filter(rule => !rule.ids.includes(item.id))}
    const nodes = next.nodes.filter(n => !children.includes(n.id) && n.id !== item.id)
    const at = next.nodes.slice(0,next.nodes.findIndex(n => n.id === item.id)).filter(n => !children.includes(n.id)).length
    nodes.splice(at,0,...next.nodes.filter(n => children.includes(n.id)).map(n => ({...n,parentId:item.parentId})))
    next = {...next,nodes}
    selected.push(...children)
  }
  if (next !== doc) commit(next,selected)
}

function detach(n: Shape, shape: Primitive, removed: Set<string>, doc: Artwork) {
  const actual = endpoints(shape)
  endpoints(n).forEach((point,i) => {
    if (!point.anchor || !removed.has(point.anchor.hostId)) return
    let p = actual[i]
    if (i === 1 && shape.type === 'line') p = rotatePoint(shape.end,shape.start,-(n.rotation ?? 0))
    point.x = p.x
    point.y = p.y
    delete point.anchor
    delete point.bearing
  })
  if (n.type === 'circle' && shape.type === 'circle') {
    if (n.radiusAnchor && removed.has(n.radiusAnchor.hostId)) {
      n.radius = shape.radius
      delete n.radiusAnchor
    }
    if (n.repeat?.hostId && removed.has(n.repeat.hostId)) {
      const host = evaluate(doc).find(p => p.id === n.repeat?.hostId)
      if (host && n.repeat.mode === 'points') {
        const parent = n.parentId ? matrixFor(doc,n.parentId) : identity
        n.repeat.fixed = pointPlacements(shape,host,matrixFor(doc,host.id),parent)
      }
      delete n.repeat.hostId
    }
  }
  if (n.showThrough) n.showThrough = n.showThrough.filter(id => !removed.has(id))
}

function deletionChoice(count: number) {
  return new Promise<string>(resolve => {
    const dialog = document.createElement('dialog')
    dialog.setAttribute('aria-label','Delete guide')
    const heading = document.createElement('h2')
    heading.textContent = 'Delete guide?'
    const message = document.createElement('p')
    message.textContent = count + (count === 1 ? ' layer depends' : ' layers depend') + ' on this selection.'
    dialog.append(heading,message)
    for (const [value,label] of [['detach','Detach and keep artwork'],['cascade','Delete guide and dependents'],['cancel','Cancel']]) {
      const button = document.createElement('button')
      button.textContent = label
      button.onclick = () => dialog.close(value)
      dialog.append(button)
    }
    dialog.onclose = () => { resolve(dialog.returnValue); dialog.remove() }
    dialog.onkeydown = event => event.stopPropagation()
    document.body.append(dialog)
    dialog.showModal()
  })
}

export async function deleteSelection() {
  const {doc,selection} = active()
  if (!selection.length) return
  const ids = subtree(doc,selection)
  const dependent = new Set(ids)
  let size = 0
  while (size !== dependent.size) {
    size = dependent.size
    for (const n of doc.nodes) {
      if ((n.parentId && dependent.has(n.parentId)) || uses(n,dependent)) dependent.add(n.id)
    }
  }
  if (dependent.size > ids.size && doc.nodes.some(n => ids.has(n.id) && !n.guide)) {
    commit({...doc,nodes:doc.nodes.map(n => ids.has(n.id) ? {...n,guide:true} : n)},selection)
    return
  }
  const choice = dependent.size > ids.size ? await deletionChoice(dependent.size - ids.size) : 'cascade'
  if (!['detach','cascade'].includes(choice) || active().doc !== doc) return
  const removed = choice === 'cascade' ? dependent : ids
  const resolved = evaluate(doc)
  const next = structuredClone(doc)
  next.nodes.forEach((n,i) => detach(n,resolved[i],removed,doc))
  next.nodes = next.nodes.filter(n => !removed.has(n.id))
  next.weaves = next.weaves?.filter(w => !w.ids.some(id => removed.has(id)))
  commit(next)
}

let clipboard: { doc: Artwork, ids: string[] } | undefined
export function copySelection() {
  const {doc, selection} = active()
  if (!selection.length) return
  // Immutable document snapshots retain source references even after a tab closes.
  clipboard = {doc,ids:roots(doc,selection).map(n => n.id)}
  useSession.setState({hasClipboard:true})
}

export function duplicate(source: Artwork, ids: string[], doc: Artwork, selected?: string) {
  const included = subtree(source,ids)
  const destination = doc.nodes.find(n => n.id === selected)
  const same = source.id === doc.id
  const original = same && !!selected && included.has(selected)
  const parentId = !original && folder(destination) ? destination.id : destination?.parentId
  const remap = new Map([...included].map(id => [id,crypto.randomUUID() as string]))
  const keep = new Set(same ? doc.nodes.map(n => n.id) : [])
  const resolved = evaluate(source)
  const names = new Set(doc.nodes.map(n => n.name))
  const rootsSet = new Set(ids)
  const copies = source.nodes.flatMap((n,i) => {
    if (!included.has(n.id)) return []
    const copy = structuredClone(n)
    const root = rootsSet.has(n.id)
    const local = same && n.parentId === parentId && (!destination || original)
    const external = new Set(source.nodes.filter(host => !included.has(host.id) && (!local || !keep.has(host.id))).map(host => host.id))
    detach(copy,resolved[i],external,source)
    copy.id = remap.get(n.id)!
    copy.pinned = false
    copy.parentId = root ? parentId : n.parentId && remap.get(n.parentId)
    if (root) {
      const stem = copy.name.replace(/ copy(?: [0-9]+)?$/, '')
      for (let count = 1; names.has(copy.name); count++) copy.name = stem + ' copy' + (count === 1 ? '' : ' ' + count)
      names.add(copy.name)
      if (!local) {
        copy.paint = resolvePaint(source,n)
        delete copy.styleId
      }
    }
    if (!same && copy.styleId) {
      copy.paint = resolvePaint(source,n)
      delete copy.styleId
    }
    const links = endpoints(copy).map(p => p.anchor)
    if (copy.type === 'circle') links.push(copy.radiusAnchor)
    for (const link of links) {
      if (!link) continue
      link.hostId = remap.get(link.hostId) ?? link.hostId
      if (link.occurrence) link.occurrence = link.occurrence.split('/').map(part => {
        const [id,slot] = part.split(':')
        return (remap.get(id) ?? id) + (slot === undefined ? '' : ':' + slot)
      }).join('/')
    }
    if (copy.type === 'circle') {
      if (copy.repeat?.hostId) copy.repeat.hostId = remap.get(copy.repeat.hostId) ?? copy.repeat.hostId
    }
    copy.showThrough = copy.showThrough?.map(id => remap.get(id) ?? id)
    return [copy]
  })
  const newIds = ids.map(id => remap.get(id)!)
  const next = structuredClone(doc)
  const index = destination ? doc.nodes.indexOf(destination) + 1 : next.nodes.length
  next.nodes.splice(index,0,...copies)
  const rules = source.weaves?.filter(w => w.ids.every(id => included.has(id))) ?? []
  if (rules.length) next.weaves = [...(doc.weaves ?? []),...rules.map(w => ({...w, ids:w.ids.map(id => remap.get(id)!)}))]
  if (!original && (destination || !same)) {
    const from = average(resolved.filter(n => rootsSet.has(n.id)).map(pivot))
    const to = destination ? evaluate(doc).find(n => n.id === destination.id)! : undefined
    const target = !to ? origin : to.type === 'circle' ? to.center : average([to.start,to.end])
    const {angle,length} = polar(from,target)
    const moved = transformed(next,newIds,0,1,length,angle)
    const first = moved.nodes.find(n => n.id === newIds[0])
    if (first && newIds.length === 1 && !folder(first)) {
      first.pinned = !doc.nodes.length
      if (destination && !folder(destination)) {
        const p = pivot(first)
        Object.assign(p,{x:0,y:0,anchor:{hostId:destination.id,index:0}})
      }
    }
    return {doc:moved,ids:newIds}
  }
  return {doc:next,ids:newIds}
}

export function pasteSelection() {
  if (!clipboard) return
  const {doc,selected} = active()
  const pasted = duplicate(clipboard.doc,clipboard.ids,doc,selected)
  commit(pasted.doc,pasted.ids)
}


// Freeze external links at rest before converting the roots out of their old parents.
// Keep internal anchor identities and the branch's own motion.
export function exportSelection(source: Artwork, ids: string[]): Artwork {
  const top=roots(source,ids)
  const selected=new Set(top.map(n=>n.id))
  const included=subtree(source,[...selected])
  const outside=new Set(source.nodes.filter(n=>!included.has(n.id)).map(n=>n.id))
  const resolved=evaluate(source)
  const nodes:Shape[]=[]
  source.nodes.forEach((original,i)=>{
    if (!included.has(original.id)) return
    const node=structuredClone(original)
    detach(node,resolved[i],outside,source)
    for (const p of endpoints(node)) if (p.anchor?.occurrence)
      p.anchor.occurrence=p.anchor.occurrence.split('/').filter(part=>included.has(part.split(':')[0])).join('/')
    if (selected.has(node.id)) {
      node.paint=resolvePaint(source,original)
      node.pinned=false
      nodes.push(reparent(source,node))
    } else nodes.push(node)
  })
  const styles=Object.fromEntries(Object.entries(source.styles??{}).filter(([key])=>nodes.some(n=>n.styleId===key)))
  const drawing:Artwork={version:1,id:crypto.randomUUID(),name:source.name+' selection',nodes,styles,
    weaves:source.weaves?.filter(w=>w.ids.every(id=>included.has(id)))}
  const centers=evaluate(drawing).filter(n=>selected.has(n.id)).map(n=>
    folder(n) ? plus(n.center,n.shift??origin) : pivot(n))
  const {length,angle}=polar(average(centers),origin)
  const result=transformed(drawing,[...selected],0,1,length,angle)
  if (selected.size===1) result.nodes.find(n=>selected.has(n.id))!.pinned=true
  return result
}
