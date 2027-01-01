import { pulsePreview } from './supersample'
import { extent, square } from './bounds'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Artwork, Instance, View } from '../contracts'
import { playbackDoc } from '../core/motion'
import { scene, transformPoint } from '../core'
import { local } from '../core/scene'
import { Layers } from './Layers'
import { independentBandSpins, rigidRotation, rotationRoots, staticMasks } from './Rotation'
import { compactPlan } from './compact'
import { shareGeometry } from './shareGeometry'
import { liveFrames } from './live'
import { followRotations, scheduleFrames } from './clock'

interface Batch { items:Instance[], spin?:{x:number,y:number,speed:number} }

// Promote densely repeated rigid branches to separate compositor layers.
// Leave sparse siblings together and preserve their original paint order.
function batches(items:Instance[],roots:Set<string>,doc:Artwork) {
  if (!roots.size || doc.weaves?.length) return [{items}]
  const result:Batch[]=[]
  let start=0
  for (let i=0;i<items.length;) {
    const node=items[i].node
    let end=i+1
    while (end<items.length && (items[end].node.parentId || items[end].node.id===node.id)) end++
    const spin=node.motion?.Spin, orbit=node.motion?.Orbit
    const effect=spin ?? orbit
    // A single band may contain hundreds of glyphs. Rotating the whole
    // painted layer avoids re-rasterizing text at each fractional angle.
    const lettering=items.slice(i,end).some(({node:n})=>n.type==='circle' && (n.kind==='Band' || n.kind==='Symbol'))
    if (effect && !(spin && orbit) && roots.has(node.id) && (lettering || (items.length>=100 && end-i>=50)) && result.length<16 &&
      !items.slice(i,end).some(s=>s.node.parentId && (s.node.motion?.Spin || s.node.motion?.Orbit))) {
      const pivot=spin ? transformPoint(local(node),node.type==='line'?node.start:node.center) : {x:0,y:0}
      if (i>start) result.push({items:items.slice(start,i)})
      result.push({items:items.slice(i,end),spin:{...pivot,speed:(effect.reverse?-360:360)/effect.seconds}})
      start=end
    }
    i=end
  }
  if (start<items.length) result.push({items:items.slice(start)})
  return result
}

export function PlaybackCanvas({doc,view,playing,thumbnail=false}: {doc:Artwork,view:View,playing:boolean,thumbnail?:boolean}) {
  const surface=useRef<HTMLDivElement>(null)
  const [visible,setVisible]=useState(!thumbnail)
  useLayoutEffect(()=>{
    if (!thumbnail) return
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting))
    observer.observe(surface.current!)
    return ()=>observer.disconnect()
  },[thumbnail])
  const clock=useRef<HTMLSpanElement>(null)
  const elapsed=useRef(0)
  const drawing=useMemo(()=>playbackDoc(doc),[doc])
  const bandSpins=useMemo(()=>!!(drawing.weaves?.length || drawing.nodes.some(n=>n.hideBelow)) &&
    independentBandSpins(drawing),[drawing])
  const initial=useMemo(()=>scene(drawing,false,0),[drawing])
  // Preserve the compositor path for rigid lettering and dense wheels.
  const plan=useMemo(()=>bandSpins || rigidRotation(drawing) ? undefined :
    compactPlan(drawing,initial,{partial:true}),[drawing,initial,bandSpins])
  const roots=useMemo(()=>bandSpins || plan ? new Set<string>():rotationRoots(drawing),[drawing,bandSpins,plan])
  const maskShapes=useMemo(()=>!plan && staticMasks(drawing) ? initial : undefined,[drawing,initial,plan])
  const [sample,setSample]=useState<{drawing:Artwork,time:number}>()
  const fallback=sample?.drawing===drawing
  const groups:Batch[]=useMemo(()=>fallback ? [{items:scene(drawing,false,sample.time)}] :
    batches(initial,roots,drawing),[initial,roots,drawing,sample,fallback])
  const update=useRef<(t:number)=>void>(()=>{})
  useLayoutEffect(()=>{
    if (plan && !fallback) {
      const svg=surface.current!.querySelector('svg')!
      svg.pauseAnimations()
      const half=thumbnail || svg.querySelector('mask') ? plan.half(extent(svg,plan)) : 0
      if (thumbnail) svg.setAttribute('viewBox',square(half))
      // The plan regroups shapes. Keep React's original children intact for
      // subsequent edits and restore them before reconciliation.
      const layer=svg.firstElementChild!
      const originals=Array.from(layer.childNodes)
      layer.replaceChildren(...originals.map(child=>child.cloneNode(true)))
      plan.apply(svg)
      // Sampled shapes must keep their editable path attributes in place.
      if (!plan.sampled) shareGeometry(svg,half)
      const quality=plan.sampled ? undefined : pulsePreview(svg,drawing,initial,thumbnail)
      const live=plan.sampled ? liveFrames(svg,plan.sampled,scene(plan.sampled,false,0),roots) : undefined
      update.current=time=>{
        if (plan.sampled && !live?.(time)) {
          setSample({drawing,time})
          return
        }
        if (!quality?.draw(time)) svg.setCurrentTime(time)
      }
      update.current(elapsed.current)
      return ()=>{
        quality?.close()
        layer.replaceChildren(...originals)
        svg.replaceChildren(layer)
      }
    }
    if (thumbnail) {
      const svgs=Array.from(surface.current!.querySelectorAll('svg'))
      let peak=1, travel=0
      for (const node of drawing.nodes) {
        const pulse=node.motion?.Pulse
        if (!pulse) continue
        if (!pulse.target || pulse.target==='scale') peak=Math.max(peak,pulse.high/pulse.low)
        if (pulse.target==='offset') travel+=peak*(pulse.high-pulse.low)
      }
      const box=square(Math.max(...svgs.map(svg=>extent(svg)))*peak+travel)
      const side=Number(box.split(' ')[2])
      svgs.forEach((svg,i)=>{
        svg.setAttribute('viewBox',box)
        const spin=groups[i]?.spin
        if (spin) svg.parentElement!.style.transformOrigin=(50+spin.x*100/side)+'% '+(50+spin.y*100/side)+'%'
      })
    }
    if (fallback) {
      update.current=time=>setSample({drawing,time})
      return
    }
    const container=surface.current!
    const spins=Array.from(container.querySelectorAll<HTMLElement>('[data-speed]'))
    const timelines=Array.from(container.querySelectorAll('svg')).filter(svg=>svg.querySelector('animateTransform'))
    for (const svg of timelines) svg.pauseAnimations()
    const fixed=bandSpins || drawing.nodes.every(n=>n.parentId || n.hidden || n.guide || roots.has(n.id))
    const live=fixed ? undefined : liveFrames(container,drawing,initial,roots)
    update.current=time=>{
      if (!fixed && !live?.(time)) { setSample({drawing,time});return }

      for (const svg of timelines) svg.setCurrentTime(time)
    }
    for (const el of spins) el.style.transform='rotate('+elapsed.current*Number(el.dataset.speed)+'deg)'
    update.current(elapsed.current)
    return ()=>{live?.(0)}
  },[initial,roots,drawing,fallback,thumbnail,plan,view.zoom,view.x,view.y])
  useLayoutEffect(()=>{
    if (!playing || !visible) return
    const start=Number(document.timeline.currentTime ?? performance.now())-elapsed.current*1000
    const limit=thumbnail?60:144
    const spins=Array.from(surface.current!.querySelectorAll<HTMLElement>('[data-speed]'))
    const stopRotation=followRotations(spins,limit,start)
    const stopFrames=scheduleFrames(limit,now=>{
      const time=elapsed.current=Math.max(elapsed.current,(now-start)/1000)
      update.current(time)
      const label=time.toFixed(1)
      if (clock.current && clock.current.textContent!==label) clock.current.textContent=label
    })
    return ()=>{
      stopFrames()
      elapsed.current=(Number(document.timeline.currentTime ?? performance.now())-start)/1000
      stopRotation(elapsed.current)
    }
  },[playing,visible,thumbnail,initial,fallback])
  const {zoom,x,y}=view
  return <div ref={surface} className={thumbnail?"playback thumbnail":"playback"} aria-hidden={thumbnail || undefined} aria-label={thumbnail?undefined:"Animation preview"}>
    {groups.map(({items,spin},index)=><div key={index} data-speed={spin?.speed}
      style={spin && !thumbnail?{transformOrigin:`calc(50% + ${(spin.x-x)*zoom}px) calc(50% + ${(spin.y-y)*zoom}px)`}:undefined}>
      <svg>
        <g style={thumbnail?undefined:{transform:`translate(50%,50%) scale(${zoom}) translate(${-x}px,${-y}px)`}}>
          <Layers doc={drawing} shapes={items} maskShapes={maskShapes} selection={[]} zoom={zoom} interactive={false} clean bandSpins={bandSpins}
            rotate={spin || fallback || !roots.size ? undefined : roots}/>
        </g>
      </svg>
    </div>)}
    {!thumbnail && <small><span ref={clock}>0.0</span> s {drawing!==doc?' · Moving crossings shown joined':''}</small>}
  </div>
}
