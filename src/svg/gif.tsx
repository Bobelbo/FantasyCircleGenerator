import { gifCanvas } from './gifCanvas'
import { GIFEncoder } from 'gifenc'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import type { Artwork, Instance } from '../contracts'
import { resolvePaint } from '../appearance'
import { scene } from '../core'
import { playbackDoc } from '../core/motion'
import { Layers } from './Layers'
import { rasterSize, reducedPalette, thresholds, type Raster } from "./raster"
import { extent } from './bounds'
import { compactPlan } from './compact'
import { timing } from './export'

// Use the shortest common visible period, without changing animation speed.
// Restrict this to independent leaves so no attached point can break symmetry.
export function gifSeconds(doc:Artwork,fps:number,independent=!!compactPlan(doc)) {
  if (!independent) return timing(doc,fps).seconds
  const byId=new Map(doc.nodes.map(n=>[n.id,n]))
  const nodes=doc.nodes.map(node=>{
    if (node.type!=='circle' || !node.motion) return node
    const {Spin,Orbit}=node.motion
    if (!Spin && !Orbit) return node
    const parent=node.parentId ? byId.get(node.parentId) : undefined
    const repeat=parent?.type==='circle' && parent.kind==='Group' ? parent.repeat : undefined
    let order=1
    // A centered spin or an orbit advances to the adjacent identical copy.
    if (parent?.type==='circle' && repeat?.mode==='around' && !repeat.offset &&
        Math.abs(repeat.span ?? 360)===360 && repeat.count>1 &&
        (Orbit || (node.center.x===parent.center.x && node.center.y===parent.center.y))) {
      order=repeat.count
    } else if (Spin && node.count>=3 && !node.hiddenEdges?.length &&
        (node.kind==='Star' || node.polygon)) {
      order=node.count
    }
    if (order===1) return node
    const motion={...node.motion}
    if (Spin) motion.Spin={...Spin,seconds:Spin.seconds/order}
    if (Orbit) motion.Orbit={...Orbit,seconds:Orbit.seconds/order}
    return {...node,motion}
  })
  try {
    const seconds=timing({...doc,nodes},fps).seconds
    if (seconds>=.1 && Math.abs(seconds*100-Math.round(seconds*100))<1e-6) return seconds
  } catch {
    // A fractional subcycle may be unsuitable for the timing calculator.
  }
  return timing(doc,fps).seconds
}

// GIF delays are whole centiseconds. Round the loop once, then distribute
// the ticks. The first frame of the next loop supplies the final endpoint.
export function gifFrames(seconds:number, fps:number) {
  const ticks=Math.round(seconds*100)
  if (!Number.isFinite(ticks) || ticks<4) throw Error('Choose a longer loop for GIF playback.')
  const count=Math.max(2,Math.min(Math.floor(ticks/2),Math.round(seconds*fps)))
  const tick=(i:number)=>Math.round(i*ticks/count)
  return Array.from({length:count},(_,i)=>({
    time:seconds*tick(i)/ticks, delay:10*(tick(i+1)-tick(i))
  }))
}

// Use the authored solid colors for a stable global palette. Reserve index
// zero exclusively for transparency, even when the drawing contains black.
function indexedPixels(doc:Artwork, ctx:CanvasRenderingContext2D, options:Raster) {
  const palette=[[0,0,0]]
  const lookup=new Map<number,number>()
  if (options.colors) palette.push(...reducedPalette(options.colors))
  else for (const node of doc.nodes) {
    const {stroke,fill}=resolvePaint(doc,node)
    for (const color of [stroke,fill]) {
      if (color==='none' || palette.length>=256) continue
      ctx.clearRect(0,0,1,1)
      ctx.fillStyle=color
      ctx.fillRect(0,0,1,1)
      const [r,g,b,a]=ctx.getImageData(0,0,1,1).data
      const key=(r<<16)|(g<<8)|b
      if (a && !lookup.has(key)) lookup.set(key,palette.push([r,g,b])-1)
    }
  }
  if (palette.length===1) palette.push([255,255,255])
  const indices=new Uint8Array(ctx.canvas.width*ctx.canvas.height)
  // A fixed spatial pattern approximates partial opacity without temporal noise.
  const limits=thresholds(ctx.canvas.width,options.dither)
  function pixels() {
    const {width,height}=ctx.canvas
    const {data}=ctx.getImageData(0,0,width,height)
    indices.fill(0)
    for (let i=0;i<indices.length;i++) {
      const j=i*4
      if (data[j+3]<=limits[(i&3)+4*(Math.floor(i/width)&3)]) continue
      const r=data[j],g=data[j+1],b=data[j+2]
      const key=(r<<16)|(g<<8)|b
      let index=lookup.get(key)
      if (!index) {
        let best=Infinity
        index=1
        for(let k=1;k<palette.length;k++) {
          const c=palette[k]
          const distance=(r-c[0])**2+(g-c[1])**2+(b-c[2])**2
          if(distance<best) { best=distance;index=k }
        }
        lookup.set(key,index)
      }
      indices[i]=index
    }
    return indices
  }
  return {palette,pixels}
}

export async function exportRaster(source:Artwork,options:Raster,signal:AbortSignal,
  fps=0,progress:(n:number)=>void=()=>{},preview?:HTMLCanvasElement,onSize?:(size:number)=>void):Promise<Blob> {
  const doc=fps ? playbackDoc(source) : source
  const initial=scene(doc,false,0)
  if (initial.truncated) throw Error('Too many instances. Export a smaller selection.')
  const plan=compactPlan(doc,initial)
  const frames=fps ? gifFrames(gifSeconds(doc,fps,!!plan),fps) : [{time:0,delay:0}]
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  const host=document.createElement('div')
  host.style.cssText='position:fixed;left:-9999px;visibility:hidden'
  host.append(svg)
  document.body.append(host)
  const root=createRoot(svg)
  const serializer=new XMLSerializer()
  function paint(shapes:Instance[]) {
    flushSync(()=>root.render(<Layers doc={doc} shapes={shapes} zoom={1} interactive={false} selection={[]} clean/>))
  }
  try {
    paint(initial)
    if (!svg.querySelector('[data-instance]')) throw Error('There is no visible artwork to export.')
    let half=extent(svg,plan)
    // Rigid leaf transforms have analytic swept bounds. Otherwise measure
    // every sampled pose to keep the canvas fixed, including moving guides.
    if (fps && plan) half=plan.half(half)
    else for (let i=1;i<frames.length;i++) {
      signal.throwIfAborted()
      paint(scene(doc,false,frames[i].time))
      half=Math.max(half,extent(svg))
      if (i%8===0) {
        progress(Math.floor(25*i/frames.length))
        await new Promise(resolve=>setTimeout(resolve,0))
      }
    }
    const size=rasterSize(half,options.units)
    if (size>2048) throw Error(size+' × '+size+' px exceeds 2048. Increase units per pixel to at least '+Math.ceil(100*half/1023)/100+'.')
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=size
    const ctx=canvas.getContext('2d',{willReadFrequently:true})!
    const indexed=indexedPixels(doc,ctx,options)
    const span=size*options.units
    svg.setAttribute('width',String(size))
    svg.setAttribute('height',String(size))
    svg.setAttribute('viewBox',[-span/2,-span/2,span,span].join(' '))
    const draw=(plan || !fps) && !doc.weaves?.length ? gifCanvas(doc,initial,svg,ctx,options.units) : undefined
    const image=new Image()
    let lastYield=performance.now()
    async function render(i:number) {
      const {time}=frames[i]
      signal.throwIfAborted()
      const shapes=i ? scene(doc,false,time) : initial
      if (draw) {
        draw(shapes)
        if (performance.now()-lastYield>35) {
          await new Promise(resolve=>setTimeout(resolve,0))
          lastYield=performance.now()
        }
        return indexed.pixels()
      }
      paint(shapes)
      if (!doc.weaves?.length) {
        gifCanvas(doc,shapes,svg,ctx,options.units)(shapes)
        if (performance.now()-lastYield>35) {
          await new Promise(resolve=>setTimeout(resolve,0))
          lastYield=performance.now()
        }
        return indexed.pixels()
      }
      const url=URL.createObjectURL(new Blob([serializer.serializeToString(svg)],{type:'image/svg+xml'}))
      try {
        image.src=url
        await image.decode()
        ctx.clearRect(0,0,size,size)
        ctx.drawImage(image,0,0)
      } finally { image.removeAttribute("src"); URL.revokeObjectURL(url) }
      return indexed.pixels()
    }
    function write(gif:ReturnType<typeof GIFEncoder>,pixels:Uint8Array,first:boolean,delay:number) {
      const {palette}=indexed
      gif.writeFrame(pixels,size,size,{palette:first?palette:undefined,delay,
        colorDepth:Math.max(2,Math.ceil(Math.log2(palette.length))),
        repeat:0,transparent:true,transparentIndex:0,dispose:2})
    }
    if (!fps || preview) {
      const output=preview ?? document.createElement('canvas')
      output.width=output.height=size
      const target=output.getContext('2d')!
      const bitmap=target.createImageData(size,size)
      let i=0
      do {
        const pixels=await render(i)
        signal.throwIfAborted()
        if (!fps && options.soft && !options.colors) target.drawImage(canvas,0,0)
        else {
          const rgba=bitmap.data
          for (let j=0;j<pixels.length;j++) {
            const color=indexed.palette[pixels[j]]
            rgba[j*4]=color[0]
            rgba[j*4+1]=color[1]
            rgba[j*4+2]=color[2]
            rgba[j*4+3]=pixels[j] ? 255 : 0
          }
          target.putImageData(bitmap,0,0)
        }
        if (preview) {
          onSize?.(size)
          if (!fps) break
          await new Promise(resolve=>setTimeout(resolve,frames[i].delay))
          i=(i+1)%frames.length
        }
      } while (preview && !signal.aborted)
      if (preview) return new Blob()
      return new Promise((resolve,reject)=>output.toBlob(blob=>blob ? resolve(blob) : reject(Error('PNG encoding failed.'))))
    }
    const gif=GIFEncoder()
    for (let i=0;i<frames.length;i++) {
      write(gif,await render(i),i===0,frames[i].delay)
      progress(Math.round((plan?0:25)+(plan?100:75)*(i+1)/frames.length))
    }
    gif.finish()
    return new Blob([gif.bytesView()],{type:'image/gif'})
  } finally {
    root.unmount()
    host.remove()
  }
}
