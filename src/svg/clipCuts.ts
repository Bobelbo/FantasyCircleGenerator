type Vertex={x:number,y:number}

// Subtract each convex rectangle by retaining the outside half of each
// successive split. The remaining pieces share winding, so one nonzero
// path covers the union without seams, even when gaps overlap.
function subtract(poly:Vertex[],rect:Vertex[]) {
  const pieces:Vertex[][]=[]
  for(let i=0;i<4 && poly.length;i++) {
    const a=rect[i], b=rect[(i+1)%4]
    const side=(p:Vertex)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
    const inside:Vertex[]=[],outside:Vertex[]=[]
    let p=poly[poly.length-1], u=side(p)
    for(const q of poly) {
      const v=side(q)
      if((u<0)!==(v<0)) {
        const t=u/(u-v)
        const hit={x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t}
        inside.push(hit)
        outside.push(hit)
      }
      ;(v<0?outside:inside).push(q)
      p=q
      u=v
    }
    if(outside.length>=3) pieces.push(outside)
    poly=inside
  }
  return pieces
}

function clipCuts(svg:SVGSVGElement,defs:Element,prefix:string,r:number) {
  const ns='http://www.w3.org/2000/svg'
  const plans: {layer:Element,d:string}[]=[]
  for(const mask of svg.querySelectorAll('mask')) {
    const gaps=Array.from(mask.children).slice(1).filter((e):e is SVGGElement=>
      e.localName==='g' && !e.hasAttribute('data-mask-instance'))
    if(!gaps.length) continue
    if(gaps.length>16 || gaps.some(g=>g.childElementCount!==1 ||
      g.firstElementChild?.localName!=='rect' || g.querySelector('animate,animateTransform'))) return false
    let pieces=[[{x:-r,y:-r},{x:r,y:-r},{x:r,y:r},{x:-r,y:r}]]
    for(const gap of gaps) {
      const rect=gap.firstElementChild as SVGRectElement
      const m=gap.transform.baseVal.consolidate()!.matrix
      const x=rect.x.baseVal.value,y=rect.y.baseVal.value,w=rect.width.baseVal.value,h=rect.height.baseVal.value
      const corners=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([u,v])=>new DOMPoint(u,v).matrixTransform(m))
      pieces=pieces.flatMap(poly=>subtract(poly,corners))
      if(pieces.length>96) break
    }
    if(pieces.length>96) return false
    const d=pieces.map(poly=>{
      const points=poly.map(p=>[+p.x.toFixed(6),+p.y.toFixed(6)].join(' '))
      return 'M'+points.join('L')+'Z'
    }).join('')
    plans.push({layer:mask.parentElement!.parentElement!,d})
  }
  // Commit only after every gap passes validation. Otherwise the standard
  // mask renderer needs the original layers intact.
  for(const {layer,d} of plans) {
    const clip=document.createElementNS(ns,'clipPath')
    const path=document.createElementNS(ns,'path')
    clip.id=prefix+'cut-'+defs.childElementCount
    path.setAttribute('d',d)
    clip.append(path)
    defs.append(clip)
    layer.setAttribute('clip-path','url(#'+clip.id+')')
  }
  return true
}

// A single ink can be rendered as coverage. White adds ink, black erases
// it. This is valid only if each successive set of occluders is a subset
// of the previous one, so an eraser never affects an unrelated layer.
export function singleInk(svg:SVGSVGElement,defs:Element,prefix:string,r:number) {
  if(svg.querySelectorAll('mask').length<4) return false
  const layers=Array.from(svg.querySelectorAll('[data-instance]'),el=>el.parentElement!)
  const root=layers[0]?.parentElement
  if(!root || root.children.length!==layers.length || layers.some(el=>el.parentElement!==root)) return false
  if(svg.querySelector('animate, [opacity]:not([opacity="1"])')) return false
  const paints=Array.from(svg.querySelectorAll('[data-instance] [stroke],[data-instance] [fill]'))
  const colors=new Set(paints.flatMap(el=>[el.getAttribute('stroke'),el.getAttribute('fill')]).filter(c=>c && c!=='none'))
  const color=Array.from(colors)[0]
  if(colors.size!==1 || !color || !/^#([\da-f]{3}|[\da-f]{6})$/i.test(color)) return false
  const entries=layers.map(layer=>{
    const mask=layer.querySelector('mask')
    const items=new Map<string,Element>()
    if(mask) for(const item of mask.querySelectorAll('[data-mask-instance]'))items.set(item.outerHTML,item)
    return {layer,items}
  })
  // Same-color source-over coverage commutes, including overlapping strokes.
  entries.sort((a,b)=>b.items.size-a.items.size)
  for(let i=1;i<entries.length;i++)
    for(const key of entries[i].items.keys())if(!entries[i-1].items.has(key))return false
  if(!entries[0].items.size)return false
  if(!clipCuts(svg,defs,prefix,r))return false
  const ns='http://www.w3.org/2000/svg'
  const mask=document.createElementNS(ns,'mask')
  const ink=document.createElementNS(ns,'rect')
  mask.id=prefix+'ink'
  mask.setAttribute('maskUnits','userSpaceOnUse')
  for(const el of [mask,ink]){
    el.setAttribute('x',String(-r))
    el.setAttribute('y',String(-r))
    el.setAttribute('width',String(r*2))
    el.setAttribute('height',String(r*2))
  }
  for(const el of paints)for(const attr of ['stroke','fill'])
    if(el.getAttribute(attr)===color)el.setAttribute(attr,'white')
  for(const [i,{layer,items}] of entries.entries()){
    layer.removeAttribute('mask')
    layer.querySelector('defs')?.remove()
    mask.append(layer)
    for(const [key,item] of items)if(!entries[i+1]?.items.has(key))mask.append(item)
  }
  defs.append(mask)
  ink.setAttribute('fill',color)
  ink.setAttribute('mask','url(#'+mask.id+')')
  root.append(ink)
  return true
}
