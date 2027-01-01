import { independentBandSpins, rigidRotation, rotationRoots, staticMasks } from './Rotation'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import type { Artwork, Instance } from '../contracts'
import { outline, scene } from '../core'
import { activeEffects, playbackDoc } from '../core/motion'
import { Layers } from './Layers'
import { extent, square } from './ArtworkView'
import { compactPlan } from './compact'
import { shareGeometry } from './shareGeometry'

const ns = 'http://www.w3.org/2000/svg'
const gcd = (a:number,b:number):number => b ? gcd(b,a%b) : a
const numeric = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/ig
const numbers = (s:string) => s.match(numeric)?.map(Number) ?? []
const tidy = (n:number) => String(+n.toFixed(6))

function validateRate(hz:number) {
  if (!Number.isInteger(hz) || hz<24 || hz>240) throw Error('Choose a whole rate from 24 to 240 Hz.')
}

export function timing(doc: Artwork, hz=0) {
  const animations = activeEffects(doc)
  let numerator = 1, denominator = 0
  for (const {effect} of animations) {
    // Decimal durations and synchronized fractions such as 8/3 must both loop exactly.
    let d=1
    while (d<=10000 && Math.abs(effect.seconds*d-Math.round(effect.seconds*d))>1e-8) d++
    const n=Math.round(effect.seconds*d)
    numerator=numerator/gcd(numerator,n)*n
    denominator=gcd(denominator,d)
    if (!n || d>10000 || numerator/denominator>60) {
      throw new Error('No common loop within 60 seconds. Check '+animations.map(a=>a.node.name).join(', ')+'.')
    }
  }
  const seconds = numerator / denominator
  if (hz) {
    validateRate(hz)
    const intervals=Math.ceil(seconds*hz)
    return {seconds,times:Array.from({length:intervals+1},(_,i)=>Math.min(1,i/(seconds*hz)))}
  }
  const fastest = Math.min(...animations.map(a=>a.effect.seconds))
  const count = Math.ceil(96 * seconds / fastest)
  if (count > 1920) throw new Error('More than 1,920 keyframes needed for '+animations.map(a=>a.node.name).join(', ')+'.')
  const times = new Set(Array.from({length:count+1},(_,i)=>i/count))
  for (const {node} of animations) {
    const flash = node.motion?.Flash
    if (!flash || flash.smoothing) continue
    const phase = flash.phase/360 % 1
    for (let i=-2;i<=seconds/flash.seconds+2;i++) for (const edge of [.25,.75]) {
      const t = (i+edge-phase)*flash.seconds/seconds
      if (t>0 && t<1) times.delete(t)
      if (t>=0 && t<=1) {
        times.add(Math.max(0,t-1e-7))
        times.add(Math.min(1,t+1e-7))
      }
    }
  }
  return {seconds, times:[...times].sort((a,b)=>a-b)}
}

// Check the interpolated translation and local path controls, including cubic handles.
// An affine transform moves the entire local curve, so also account for its scale.
function controls(doc:Artwork,time:number) {
  const result:number[]=[]
  for (const {node,matrix:m} of scene(doc,false,time)) {
    const scale=Math.hypot(m[0],m[1])
    result.push(m[4],m[5],scale)
    if (node.type==='line') result.push(...numbers(outline(node)))
    else result.push(node.center.x,node.center.y,node.radius)
    result.push(NaN)
  }
  return result
}
function refine(doc:Artwork, seconds:number, times:number[]) {
  if (!doc.nodes.some(n=>n.motion?.Spin || n.motion?.Orbit || n.motion?.Pulse)) return times
  const budget=Math.min(1921,Math.floor(180000/Math.max(1,scene(doc,false).length)))
  const result=[0]
  const sample=(t:number)=>controls(doc,t*seconds)
  function check(a:number,b:number,from:number[],to:number[]) {
    if (result.length>=budget || b-a<1e-9)
      throw Error('Cannot match motion within 0.25 units for '+activeEffects(doc).map(a=>a.node.name).join(', ')+'.')
    const mid=(a+b)/2
    const actual=sample(mid)
    let start=0
    for(let i=0;i<actual.length;i++) {
      if (Number.isNaN(actual[i])) {start=i+1;continue}
      const factor=i>start+2?actual[start+2]:1
      if (Math.abs(actual[i]-(from[i]+to[i])/2)*factor>.15) {
        check(a,mid,from,actual)
        check(mid,b,actual,to)
        return
      }
    }
    result.push(b)
  }
  let last=sample(0)
  for(let i=1;i<times.length;i++) {
    const next=sample(times[i])
    check(times[i-1],times[i],last,next)
    last=next
  }
  return result
}

function decompose(s:string) {
  const [a,b,c,d,x,y] = numbers(s)
  if (!s.startsWith('matrix')) return [[a,b],[c ?? 0],[1,1]]
  const scale = Math.hypot(a,b)
  return [[x,y],[Math.atan2(b,a)*180/Math.PI],[scale,(a*d-b*c)/scale]]
}

function addTrack(el:Element, attr:string, values:string[], duration:number, keyTimes:string, discrete:boolean) {
  if (values.every(v=>v===values[0])) return
  function add(samples:string[],type?:string) {
    const anim = document.createElementNS(ns,type?'animateTransform':'animate')
    anim.setAttribute('attributeName',attr)
    if (type) {
      anim.setAttribute('type',type)
      anim.setAttribute('additive','sum')
    }
    if (discrete) anim.setAttribute('calcMode','discrete')
    anim.setAttribute('dur',duration+'s')
    anim.setAttribute('repeatCount','indefinite')
    anim.setAttribute('values',samples.join(';'))
    anim.setAttribute('keyTimes',keyTimes)
    el.append(anim)
  }
  if (attr==='transform') {
    const parts = values.map(decompose)
    for (let i=1;i<parts.length;i++) {
      const delta = parts[i-1][1][0]-parts[i][1][0]
      parts[i][1][0] += 360*Math.round(delta/360)
    }
    // Keep constant factors in their original position in T · R · S.
    // A constant after a changing factor needs its own inner transform.
    let moving = false
    el.removeAttribute('transform')
    for (const [i,type] of ['translate','rotate','scale'].entries()) {
      const samples=parts.map(frame=>frame[i].map(tidy).join(' '))
      if (samples.some(v=>v!==samples[0])) {
        add(samples,type)
        moving = true
      } else if (samples[0]!==['0 0','0','1 1'][i]) {
        if (moving) {
          const outer=document.createElementNS(ns,'g')
          el.before(outer)
          outer.append(el,...el.querySelectorAll(':scope > animateTransform'))
          const prefix=el.getAttribute('transform')
          if (prefix) outer.setAttribute('transform',prefix)
          el.removeAttribute('transform')
          moving=false
        }
        const prefix=el.getAttribute('transform') ?? ''
        el.setAttribute('transform',prefix+type+'('+samples[0]+')')
      }
    }
  } else {
    if (attr==='d' && values.some(v=>v.replace(numeric,'#')!==values[0].replace(numeric,'#')))
      throw new Error('Path commands change during playback. Check moving radii and curves.')
    add(values)
  }
}

const watched = new Set(['transform','d','points','x','y','cx','cy','r','x1','x2','y1','y2','opacity','stroke-width','width','height','font-size'])
export async function exportSVG(source:Artwork, animated:boolean, progress:(n:number)=>void, signal:AbortSignal, hz=0) {
  const doc = animated ? playbackDoc(source) : source
  if (animated && hz) validateRate(hz)
  const bandSpins = animated && independentBandSpins(doc)
  const initial=scene(doc,false,animated ? 0 : undefined)
  const plan = animated && !bandSpins ? compactPlan(doc,initial,{partial:true}) : undefined
  const sampled=plan?.sampled ?? doc
  const sampledIds=plan?.sampled && new Set(sampled.nodes.map(n=>n.id))
  const rotate = animated && !plan && (bandSpins || rigidRotation(doc))
  const singleFrame=!animated || bandSpins || (plan && !sampledIds)
  const {seconds,times:base} = !singleFrame || (plan && hz)
    ? timing(plan && hz ? doc : sampled,rotate ? 0 : hz)
    : {seconds:0,times:[0]}
  const times=singleFrame ? [0] : !hz || rotate ? refine(sampled,seconds,base) : base
  const svg = document.createElementNS(ns,'svg')
  svg.style.cssText='position:fixed;left:-9999px;visibility:hidden'
  document.body.append(svg)
  const root = createRoot(svg)
  const reuseMasks=animated && staticMasks(doc)
  let maskShapes:Instance[] | undefined
  let output:SVGSVGElement | undefined
  const tracks:{index:number,attr:string,values:string[]}[]=[]
  // A partial plan paints all layers once. Later frames contain just
  // the sampled branches, in the same relative order as the first.
  function elements(container:SVGSVGElement) {
    if (!sampledIds) return container.querySelectorAll('*')
    const result:Element[]=[]
    for (const layer of container.querySelectorAll('[data-instance]')) {
      if (sampledIds.has(layer.getAttribute('data-node-id')!)) result.push(layer,...layer.querySelectorAll('*'))
    }
    return result
  }
  let half=0
  try {
    let last=performance.now()
    for (const [i,t] of times.entries()) {
      signal.throwIfAborted()
      const shapes=i===0 ? initial : scene(sampled,false,t*seconds)
      const count=sampledIds && i===0 ? shapes.filter(s=>sampledIds.has(s.node.id)).length : shapes.length
      if (shapes.truncated || (animated && count*times.length>180000))
        throw new Error('Too many instances for this export. Export a smaller selection.')
      if (reuseMasks) maskShapes ??= shapes
      flushSync(()=>root.render(<Layers doc={doc} maskShapes={maskShapes} shapes={shapes} zoom={1} interactive={false} selection={[]} clean bandSpins={bandSpins} rotate={rotate && !bandSpins && i===0 ? rotationRoots(doc) : undefined}/>))
      const els=!singleFrame && !rotate ? elements(svg) : undefined
      if (!output) {
        if (!svg.querySelector('[data-instance]')) throw new Error('There is no visible artwork to export.')
        output=svg.cloneNode(true) as SVGSVGElement
        output.removeAttribute('style')
        els?.forEach((el,index)=>{
          for (const attr of el.getAttributeNames()) if (watched.has(attr)) tracks.push({index,attr,values:[]})
        })
      }
      for (const track of tracks) {
        const value=els?.[track.index]?.getAttribute(track.attr)
        if (value==null) throw new Error('The visible geometry changes structure during this loop.')
        track.values.push(value)
      }
      half=Math.max(half,extent(svg,plan))
      if (performance.now()-last>35) {
        progress(Math.round(100*(i+1)/times.length))
        await new Promise(resolve=>setTimeout(resolve,0))
        last=performance.now()
      }
    }
    if (!output) throw new Error('No frames.')
    const targets=tracks.length ? elements(output) : []
    if (plan) {
      half=plan.half(half)
      plan.apply(output,hz,seconds)
    }
    const keys=times.map(t=>String(+t.toFixed(9))).join(';')
    for (const {index,attr,values} of tracks) addTrack(targets[index],attr,values,seconds,keys,!!hz)
    if (rotate && hz) for (const track of output.querySelectorAll('animateTransform')) {
      const period=parseFloat(track.getAttribute('dur')!)
      const [angle,x,y]=numbers(track.getAttribute('to')!)
      const frames=Math.ceil(period*hz)
      const ticks=Array.from({length:frames+1},(_,i)=>Math.min(1,i/(period*hz)))
      track.removeAttribute('from')
      track.removeAttribute('to')
      track.setAttribute('calcMode','discrete')
      track.setAttribute('keyTimes',ticks.map(t=>String(+t.toFixed(9))).join(';'))
      track.setAttribute('values',ticks.map(t=>tidy(t*angle)+' '+x+' '+y).join(';'))
    }
    if (animated) shareGeometry(output,half)
    output.setAttribute('viewBox',square(half))
    const metadata=document.createElementNS(ns,'metadata')
    metadata.id='mcg-v1'
    metadata.textContent=JSON.stringify(source)
    output.prepend(metadata)
    return new XMLSerializer().serializeToString(output)
  } finally {
    root.unmount()
    svg.remove()
  }
}
