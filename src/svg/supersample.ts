import type { Artwork, Instance } from '../contracts'
import { resolvePaint } from '../appearance'
import { amplitude } from '../core/motion'
import { outline, transformPoint } from '../core'

// Measure actual callback spacing as well as synchronous work. A compositor
// stall may only be visible on the following frame. Ignore pause/tab gaps.
export function playbackBudget(limit:number) {
  const intervals:number[]=[]
  let previous=0, period=1000/60, debt=0
  return (now:number,cost:number)=>{
    const dt=now-previous
    previous=now
    if (dt<=0 || dt>=100) return false
    // A single early callback after resume must not set the display rate.
    intervals.push(dt)
    if (intervals.length===12) {
      const median=intervals.sort((a,b)=>a-b)[6]
      period=Math.max(1000/limit,Math.min(period,median))
      intervals.length=0
    }
    const late=dt>period*1.55 && dt<100
    debt=Math.max(0,debt+(late || cost>period*.6 ? 3 : -1))
    return debt>=18
  }
}

// Separate static SVG runs from moving sprites in paint order. The source SVG
// stays mounted for its definitions, sizing, and an immediate native fallback.
export function pulsePreview(svg:SVGSVGElement,doc:Artwork,items:Instance[],thumbnail:boolean) {
  const moving=items.filter(s=>s.node.motion?.Spin || s.node.motion?.Pulse || s.node.motion?.Orbit)
  if (!moving.some(s=>s.node.motion?.Pulse) || moving.length>24 || doc.weaves?.length) return
  if (moving.some(({node:n})=>n.type!=='circle' || n.motion?.Orbit ||
    (n.kind && !['Dot','Arc','Star'].includes(n.kind)) || n.hideBelow || n.bend)) return
  // A moving descendant of a cover also animates the corresponding cut.
  if (svg.querySelector('[data-mask-instance] animateTransform')) return
  const root=svg.querySelector(':scope > g') as SVGGElement
  const nodes=new Map(items.map(s=>[s.key,s]))
  const children=Array.from(root.children)
  const budget=playbackBudget(thumbnail?60:144)
  const host=document.createElement('div')
  host.style.cssText='position:absolute;inset:0;pointer-events:none'
  const draws:((t:number)=>void)[]=[]
  let disabled=false,lastTime=0,width=0,height=0,dpr=0
  const stop=()=>{
    disabled=true
    host.remove()
    svg.style.visibility=''
    draws.length=0
  }
  function layout() {
    if (disabled) return
    const transform=root.getScreenCTM()
    const rect=svg.getBoundingClientRect()
    if (!transform || !rect.width || !rect.height) return
    const zoom=Math.hypot(transform.a,transform.b)
    const density=window.devicePixelRatio
    if (width===rect.width && height===rect.height && dpr===density) return
    width=rect.width
    height=rect.height
    dpr=density
    const fragment=document.createDocumentFragment()
    let area=0
    draws.length=0
    let run:Element|undefined
    for (const child of children) {
      const layer=child.querySelector<SVGGElement>(':scope > [data-instance]')
      const item=nodes.get(layer?.dataset.instance ?? '')
      if (!layer || !item) return stop()
      const {node,matrix,opacity=1}=item
      const pulse=node.motion?.Pulse,spin=node.motion?.Spin
      if (!pulse && !spin) {
        if (!run) {
          const still=svg.cloneNode(false) as SVGSVGElement
          still.style.cssText='position:absolute;inset:0'
          run=root.cloneNode(false) as Element
          still.append(run)
          fragment.append(still)
        }
        // Keep mask definitions on the original SVG, with unique IDs.
        const wrapper=child.cloneNode(false)
        wrapper.appendChild(layer.cloneNode(true))
        run.appendChild(wrapper)
        continue
      }
      if (node.type!=='circle' || child.hasAttribute('mask')) return stop()
      run=undefined
      const paint=resolvePaint(doc,node)
      const factor=pulse ? amplitude(pulse,0)/100 : 1
      const scale=zoom*Math.hypot(matrix[0],matrix[1])/factor
      const peak=pulse ? Math.max(pulse.low,pulse.high)/100 : 1
      const size=2*Math.ceil((node.radius+paint.width*2)*scale*peak*density+3)
      area+=size*size
      if (!Number.isFinite(area) || area>(thumbnail?120000:900000)) return stop()
      const center=transformPoint(matrix,node.center)
      const x=transform.a*center.x+transform.e-rect.left
      const y=transform.d*center.y+transform.f-rect.top
      const side=size/density
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=size*2
      canvas.style.cssText='position:absolute;will-change:transform;width:'+side+'px;height:'+side+'px;left:'+(x-side/2)+'px;top:'+(y-side/2)+'px'
      const ctx=canvas.getContext('2d')
      if (!ctx) return stop()
      ctx.translate(size,size)
      ctx.scale(2*scale*peak*density,2*scale*peak*density)
      const reflected=matrix[0]*matrix[3]-matrix[1]*matrix[2]<0
      ctx.rotate(Math.atan2(matrix[1],matrix[0]))
      if (reflected) ctx.scale(1,-1)
      ctx.translate(-node.center.x,-node.center.y)
      const path=new Path2D(outline(node))
      ctx.globalAlpha=opacity*paint.opacity
      if (paint.fill!=='none' || node.kind==='Dot') {
        ctx.fillStyle=paint.fill==='none'?paint.stroke:paint.fill
        ctx.fill(path)
      }
      if (paint.stroke!=='none' && paint.width>0) {
        ctx.strokeStyle=paint.stroke
        ctx.lineWidth=paint.width
        ctx.stroke(path)
      }
      const speed=spin ? (Boolean(spin.reverse)!==reflected?-360:360)/spin.seconds : 0
      draws.push(t=>{
        const ratio=pulse ? amplitude(pulse,t)/(100*peak) : 1
        canvas.style.transform='rotate('+speed*t+'deg) scale('+ratio+')'
      })
      fragment.append(canvas)
    }
    if (!draws.length) return stop()
    host.replaceChildren(fragment)
    svg.after(host)
    svg.style.visibility='hidden'
    draws.forEach(render=>render(lastTime))
  }
  layout()
  if (disabled || !draws.length) return
  const observer=new ResizeObserver(()=>{
    layout()
    if (disabled) svg.setCurrentTime(lastTime)
  })
  observer.observe(svg)
  return {
    draw(time:number) {
      if (disabled) return false
      const start=performance.now()
      lastTime=time
      draws.forEach(render=>render(time))
      if (budget(time*1000,performance.now()-start)) stop()
      return !disabled
    },
    close(){ observer.disconnect();stop() }
  }
}
