import type { Artwork, Effect, Instance, Point, Shape } from '../contracts'
import { scene } from '../core'
import { frames } from '../core/motion'

export interface CompactPlan {
  sampled?:Artwork
  apply(svg:SVGSVGElement, hz?:number, seconds?:number):void
  measure(layer:SVGGElement, matrix:DOMMatrix, box:DOMRect, margin:number):void
  half(halfAtZero:number):number
}

function hosts(node:Shape) {
  return node.type==='circle'
    ? [node.center.anchor?.hostId,node.radiusAnchor?.hostId,node.repeat?.hostId]
    : [node.start.anchor?.hostId,node.end.anchor?.hostId,...(node.path?.knots.map(k=>k.point.anchor?.hostId) ?? [])]
}

function independent(node:Shape) {
  const m=node.motion
  if (!m || m.Flash || node.guide || node.type==='circle' && (node.kind==='Group' || node.repeat)) return false
  // A pure orbit has the same rotation delta as spin, around the
  // parent's center. Other local transforms would change that pivot.
  if (m.Orbit) return !m.Spin && !m.Pulse && (node.scale ?? 1)===1
  const pulse=m.Pulse
  return !pulse || ((pulse.target ?? 'scale')==='scale' && !node.lockSpacing && !node.lockWidth &&
    Math.min(pulse.low,pulse.high)>0)
}

function sampledBranch(doc:Artwork, nodes:Map<string,Shape>, ids:Set<string>) {
  // Include every dependency necessary for evaluating a sampled endpoint.
  for (const id of ids) {
    const n=nodes.get(id)!
    for (const host of [n.parentId,...hosts(n)]) if (host && nodes.has(host)) ids.add(host)
  }
  return {...doc,nodes:doc.nodes.filter(n=>ids.has(n.id)),weaves:[]}
}

// A leaf's local spin and uniform scale commute with its initial scale and
// rotation. Placing the delta inside the instance matrix also handles reflected
// ancestors without reversing the authored direction a second time.
export function compactPlan(doc:Artwork, initial?:Instance[], options?:{partial:boolean}):CompactPlan|undefined {
  const moving=new Set<string>()
  const woven=new Set(doc.weaves?.filter(w=>w.rule!=='joined').flatMap(w=>w.ids))
  const nodes=new Map(doc.nodes.map(node=>[node.id,node]))
  const followers=new Map<string,string[]>()
  const sampledIds=new Set<string>()
  for (const n of doc.nodes) {
    for (const id of [n.parentId,...hosts(n)]) if (id) {
      const list=followers.get(id) ?? []
      list.push(n.id)
      followers.set(id,list)
    }
    if (!Object.values(n.motion ?? {}).some(Boolean)) continue
    moving.add(n.id)
    if (!independent(n)) sampledIds.add(n.id)
    // Weave cuts are fixed in world coordinates outside the instance.
    let member:Shape|undefined=n
    while (member) {
      if (woven.has(member.id)) sampledIds.add(n.id)
      member=member.parentId ? nodes.get(member.parentId) : undefined
    }
  }
  // Set iteration includes newly added dependents, including chained anchors.
  for (const id of moving) {
    const dependents=followers.get(id)
    if (!dependents) continue
    sampledIds.add(id)
    for (const child of dependents) {
      moving.add(child)
      sampledIds.add(child)
    }
  }
  if (!moving.size || moving.size===sampledIds.size) return
  if (sampledIds.size && (!options?.partial || doc.nodes.some(n=>n.hideBelow) || doc.weaves?.length)) return
  const sampled=sampledIds.size ? sampledBranch(doc,nodes,sampledIds) : undefined
  const items=new Map<string,{pivot:Point, spin?:Effect, pulse?:Effect, scale:number}>()
  for (const {key,node} of initial ?? scene(doc,false,0)) {
    if (!moving.has(node.id) || sampledIds.has(node.id)) continue
    const orbit=node.motion?.Orbit
    const pivot=orbit ? frames.get(node)!.pivot : node.type==='circle'?node.center:node.start
    items.set(key,{pivot, spin:orbit ?? node.motion?.Spin,
      pulse:node.motion?.Pulse, scale:frames.get(node)?.scale ?? 1})
  }
  if (!items.size) return

  let sweep=0
  return {
    sampled,
    measure(layer,m,box,margin) {
      const item=items.get(layer.dataset.instance!)
      if (!item) return
      const {pivot:{x,y},pulse,scale}=item
      const peak=pulse ? Math.max(pulse.low,pulse.high)/(100*scale) : 1
      const center=Math.max(Math.abs(m.a*x+m.c*y+m.e),Math.abs(m.b*x+m.d*y+m.f))
      // The radius projects onto each axis by the norm of the corresponding matrix row.
      const unit=Math.max(Math.hypot(m.a,m.c),Math.hypot(m.b,m.d))
      const stroke=margin/(Math.hypot(m.a,m.b) || 1)
      function include(bounds:DOMRect,g?:DOMMatrix) {
        for (const u of [bounds.x,bounds.x+bounds.width]) for (const v of [bounds.y,bounds.y+bounds.height]) {
          const dx=(g ? g.a*u+g.c*v+g.e : u)-x
          const dy=(g ? g.b*u+g.d*v+g.f : v)-y
          sweep=Math.max(sweep,center+peak*unit*(Math.hypot(dx,dy)+stroke))
        }
      }
      // Corners of a whole band box can be far outside every glyph.
      const glyphs=layer.querySelectorAll('text')
      if (!glyphs.length) include(box)
      for (const glyph of glyphs) include(glyph.getBBox(),glyph.transform.baseVal.consolidate()?.matrix)
    },
    half:halfAtZero=>Math.max(halfAtZero,sweep),
    apply(svg,hz=0,seconds) {
      for (const layer of svg.querySelectorAll<SVGGElement>('[data-instance],[data-mask-instance]')) {
        const item=items.get(layer.dataset.instance ?? layer.dataset.maskInstance!)
        if (!item) continue
        const {pivot:{x,y},spin,pulse,scale}=item
        if (pulse && pulse.high!==pulse.low) {
          const origin=group(layer)
          origin.setAttribute('transform',`translate(${x} ${y})`)
          const stretch=group(origin)
          group(stretch).setAttribute('transform',`translate(${-x} ${-y})`)
          track(stretch,'scale',pulse,hz,seconds,t=>{
            const wave=Math.sin(Math.PI*(t+pulse.phase/360))
            return String((pulse.low+(pulse.high-pulse.low)*wave*wave)/(100*scale))
          })
        }
        if (spin) {
          const center=' '+x+' '+y
          track(layer,'rotate',spin,hz,seconds,t=>t*(spin.reverse?-360:360)+center)
        }
      }
    }
  }
}

const ns='http://www.w3.org/2000/svg'
function group(parent:Element) {
  const child=document.createElementNS(ns,'g')
  child.append(...parent.childNodes)
  parent.append(child)
  return child
}

function track(layer:Element,type:'rotate'|'scale',effect:Effect,hz:number,seconds:number|undefined,value:(cycles:number)=>string) {
  const anim=document.createElementNS(ns,'animateTransform')
  const duration=hz && seconds ? seconds : effect.seconds
  anim.setAttribute('attributeName','transform')
  anim.setAttribute('type',type)
  if (type==='rotate') anim.setAttribute('additive','sum')
  anim.setAttribute('dur',duration+'s')
  anim.setAttribute('repeatCount','indefinite')
  anim.setAttribute('calcMode',hz?'discrete':'linear')
  if (!hz && type==='rotate') {
    anim.setAttribute('from',value(0))
    anim.setAttribute('to',value(1))
  } else {
    // Fixed-rate tracks share a clock even for fractional cycle lengths.
    // Continuous scale interpolates just one cosine period.
    const intervals=hz ? duration*hz : 128
    const times=Array.from({length:Math.ceil(intervals)+1},(_,i)=>Math.min(1,i/intervals))
    if (hz) anim.setAttribute('keyTimes',times.join(';'))
    anim.setAttribute('values',times.map(t=>value(t===1?0:t*duration/effect.seconds)).join(';'))
  }
  layer.append(anim)
}
