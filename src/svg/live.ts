import type { Artwork, Instance } from '../contracts'
import { scene } from '../core'
import { resolvePaint } from '../appearance'
import { staticMasks } from './Rotation'
import { shapeElement } from './Layers'

// Keep the SVG tree mounted during playback. Only the geometry of linked
// sources can change, and a repeated source shares its local geometry.
export function liveFrames(svg: Element, doc: Artwork, all: Instance[], roots: Set<string>) {
  if (!staticMasks(doc)) return
  // Hide only at emission. Linked shapes can still resolve every moving
  // host and requested repeat occurrence through the evaluator.
  const active=roots.size ? {...doc,nodes:doc.nodes.map(n=>roots.has(n.id)?{...n,hidden:true}:n)} : doc
  const initial=roots.size ? scene(active,false,0) : all
  const elements = new Map(Array.from(svg.querySelectorAll<SVGGElement>('[data-instance]'), el=>[el.dataset.instance,el]))
  const paints = new Map(doc.nodes.map(n=>[n.id,resolvePaint(doc,n)]))
  const dynamic = new Set(doc.nodes.filter(n=>n.type==='line'
    ? n.start.anchor || n.end.anchor || n.path?.knots.some(k=>k.point.anchor)
    : n.center.anchor || n.radiusAnchor).map(n=>n.id))
  const targets = initial.map(({key})=>elements.get(key))
  for (const [i,{node}] of initial.entries()) {
    if (node.type==='circle' && node.kind==='Group') continue
    if (!targets[i]) return // seam deduplication can change the list
    if (node.type==='circle' && (node.kind==='Symbol'||node.kind==='Band') && (dynamic.has(node.id)||node.lockSpacing)) return
  }
  let previous=initial
  return (time:number)=>{
    const next=scene(active,false,time)
    if (next.length!==initial.length || next.some((item,i)=>item.key!==initial[i].key)) return false
    const geometry=new Map<string,Record<string,string|number>>()
    for (let i=0;i<next.length;i++) {
      const el=targets[i]
      if (!el) continue
      const {matrix,node,opacity=1}=next[i]
      const before=previous[i]
      const paint=paints.get(node.id)!
      const body=el.firstElementChild!
      if (matrix.some((v,j)=>v!==before.matrix[j])) {
        el.setAttribute('transform','matrix('+matrix.join(',')+')')
        if (node.lockWidth) {
          const glyph=node.type==='circle' && (node.kind==='Symbol'||node.kind==='Band')
          body.setAttribute('stroke-width',String(paint.width*(glyph ? .15 : 1)/Math.hypot(matrix[0],matrix[1])))
        }
      }
      if (opacity!==before.opacity) body.setAttribute('opacity',String(opacity*paint.opacity))
      if (dynamic.has(node.id)) {
        let attrs=geometry.get(node.id)
        if (!attrs) {
          attrs=shapeElement(node).props
          geometry.set(node.id,attrs!)
        }
        const shape=body.firstElementChild!
        for (const [key,value] of Object.entries(attrs!)) {
          if (shape.getAttribute(key)!==String(value)) shape.setAttribute(key,String(value))
        }
      }
    }
    previous=next
    return true
  }
}
