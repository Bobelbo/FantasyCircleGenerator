import type { ReactNode } from 'react'
import type { Artwork, Effect, Instance, Point } from '../contracts'
import { identity, local, transformPoint } from '../core/scene'

// Independent branches can run on the SVG timeline even when another
// branch depends on a moving anchor and needs new geometry every frame.
export function rotationRoots(doc: Artwork) {
  const roots = new Set<string>()
  const byId = new Map(doc.nodes.map(n=>[n.id,n]))
  const blocked = new Set<string>()
  if (doc.nodes.some(n=>n.hideBelow)) return roots
  for (const n of doc.nodes) {
    let root=n
    while (root.parentId && byId.has(root.parentId)) root=byId.get(root.parentId)!
    if (n.motion?.Pulse || n.motion?.Flash) blocked.add(root.id)
    if (n.motion?.Spin || n.motion?.Orbit) roots.add(root.id)
    const hosts = n.type==='circle'
      ? [n.center.anchor?.hostId,n.radiusAnchor?.hostId,n.repeat?.hostId]
      : [n.start.anchor?.hostId,n.end.anchor?.hostId,...(n.path?.knots.map(k=>k.point.anchor?.hostId)??[])]
    for (const id of hosts) {
      const host = id && byId.get(id)
      if (host && (host.parentId!==n.parentId || host.motion?.Spin || host.motion?.Orbit || host.motion?.Pulse))
        blocked.add(root.id)
    }
  }
  for (const id of blocked) roots.delete(id)
  return roots
}

export function rigidRotation(doc:Artwork) {
  const roots=rotationRoots(doc)
  return roots.size>0 && doc.nodes.every(n=>n.parentId || roots.has(n.id) ||
    (!n.motion && n.type==='circle' && !n.kind && !n.center.anchor && !n.radiusAnchor))
}

// The flat scene already contains the initial world transforms.
// Wrap each branch once in its additional turn, keeping the pivot in the
// parent's initial world frame. Reflected parents invert angular direction.
export function rotatingBranches(items:Instance[], paint:ReactNode[], roots:Set<string>) {
  const children = new Map<string, number[][]>()
  const runs=new Map<string,number[]>()
  const enabled=new Set<string>()
  for (let i=0;i<items.length;i++) {
    const {key,node}=items[i]
    const parentKey=node.parentId ? key.slice(0,key.lastIndexOf('/')) : ''
    if (node.parentId ? enabled.has(parentKey) : roots.has(node.id)) enabled.add(key)
    const runKey=parentKey+'/'+node.id
    let run=runs.get(runKey)
    if (!run) {
      run=[]
      runs.set(runKey,run)
      const list=children.get(parentKey) ?? []
      children.set(parentKey,list)
      list.push(run)
    }
    run.push(i)
  }
  function branch(key:string,parent?:Instance):ReactNode {
    return children.get(key)?.map(run=>{
      const i=run[0]
      const item=items[i]
      const {node}=item
      const base=parent?.matrix ?? identity
      const sign=base[0]*base[3]-base[1]*base[2]<0?-1:1
      let body:ReactNode=run.map(j=>node.type==='circle' && node.kind==='Group'
        ? branch(items[j].key,items[j]) : paint[j])
      if (!enabled.has(item.key)) return body
      function wrap(effect:Effect,pivot:Point) {
        const center=pivot.x+' '+pivot.y
        const delta=sign*(effect.reverse?-360:360)
        body=<g key={item.key}>
          <animateTransform attributeName="transform" type="rotate" from={'0 '+center} to={delta+' '+center}
            calcMode="linear" dur={effect.seconds+'s'} repeatCount="indefinite"/>
          {body}
        </g>
      }
      if (node.motion?.Spin) {
        const pivot=node.type==='circle'?node.center:node.start
        wrap(node.motion.Spin,transformPoint(base,transformPoint(local(node),pivot)))
      }
      if (node.motion?.Orbit) {
        const pivot=parent?.node.type==='circle'?parent.node.center:{x:0,y:0}
        wrap(node.motion.Orbit,transformPoint(base,pivot))
      }
      return body
    })
  }
  return branch('')
}

// A spinning band can turn inside a stationary mask. Its world-space
// occluders and unrelated crossing gaps must stay outside the turn.
export function independentBandSpins(doc:Artwork) {
  return independentBands(doc) && doc.nodes.every(({motion:m}) =>
    !m || !Object.values(m).some(Boolean) || (m.Spin && !m.Orbit && !m.Pulse && !m.Flash))
}

// Other effects still need evaluated frames, but an independent band's
// position and opacity cannot change any of the mask plans.
function independentBands(doc:Artwork) {
  const bands=new Set<string>()
  for (const node of doc.nodes) {
    const motion=node.motion
    if (!motion || !Object.values(motion).some(Boolean)) continue
    if (node.type!=='circle' || node.kind!=='Band' || node.parentId || node.repeat || node.hideBelow) return false
    bands.add(node.id)
  }
  if (!bands.size || doc.weaves?.some(w=>w.ids.some(id=>bands.has(id)))) return false
  for (const n of doc.nodes) {
    const hosts=n.type==='circle' ? [n.center.anchor?.hostId,n.radiusAnchor?.hostId,n.repeat?.hostId]
      : [n.start.anchor?.hostId,n.end.anchor?.hostId,...(n.path?.knots.map(k=>k.point.anchor?.hostId)??[])]
    if (hosts.some(id=>id && bands.has(id))) return false
  }
  return true
}

export function staticMasks(doc:Artwork) {
  if (!doc.weaves?.length && !doc.nodes.some(n=>n.hideBelow)) return true
  return independentBands(doc) || doc.nodes.every(({motion:m}) =>
    !m?.Spin && !m?.Orbit && (!m?.Pulse || m.Pulse.target==='opacity'))
}
