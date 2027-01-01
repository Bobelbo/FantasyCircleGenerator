import { singleInk } from './clipCuts'
const ns = 'http://www.w3.org/2000/svg'
let sequence = 0

function maskBounds(mask:Element,radius:number) {
  mask.setAttribute('maskUnits','userSpaceOnUse')
  for (const element of [mask,mask.firstElementChild!]) {
    element.setAttribute('x',String(-radius))
    element.setAttribute('y',String(-radius))
    element.setAttribute('width',String(2*radius))
    element.setAttribute('height',String(2*radius))
  }
}

// All black interiors follow the local weave cuts and commute. Compare
// complete interiors (including motion) independently of their list order.
function groupMasks(svg:SVGSVGElement,defs:Element,prefix:string,radius:number) {
  const masks=new Map<Element,Map<string,Element>>()
  for (const mask of svg.querySelectorAll('mask')) {
    maskBounds(mask,radius)
    const items=new Map<string,Element>()
    for (const item of mask.querySelectorAll('[data-mask-instance]')) items.set(item.outerHTML,item)
    masks.set(mask.parentElement!.parentElement!,items)
  }
  function groupFrom(first:Element) {
    const items=masks.get(first)!
    if (!items.size) return
    let shared=Array.from(items.keys())
    const layers=[first]
    for (let next=first.nextElementSibling;next;next=next.nextElementSibling) {
      const other=masks.get(next)
      if (!other) break
      const common=shared.filter(key=>other.has(key))
      if (!common.length) break
      shared=common
      layers.push(next)
    }
    if (layers.length===1) return
    const mask=document.createElementNS(ns,'mask')
    mask.id=prefix+'mask-'+defs.childElementCount
    const background=document.createElementNS(ns,'rect')
    background.setAttribute('fill','white')
    mask.append(background)
    maskBounds(mask,radius)
    defs.append(mask)
    const group=document.createElementNS(ns,'g')
    group.setAttribute('mask','url(#'+mask.id+')')
    first.before(group)
    for (const layer of layers) {
      group.append(layer)
      const local=layer.querySelector('mask')!
      const interiors=masks.get(layer)!
      for (const key of shared) {
        const item=interiors.get(key)!
        interiors.delete(key)
        if (layer===first) mask.append(item)
        else item.remove()
      }
      if (local.childElementCount===1) {
        local.parentElement!.remove()
        layer.removeAttribute('mask')
      }
    }
    // A subset can have another shared interior underneath this one.
    for (const layer of layers) groupFrom(layer)
  }
  for (const layer of masks.keys()) groupFrom(layer)
}

// Run after motion is attached. Equal paths at time zero may have distinct
// animated controls, and locked lettering can differ between copies.
export function shareGeometry(svg:SVGSVGElement,half:number) {
  const defs=document.createElementNS(ns,'defs')
  const prefix='mcg-shape-'+(++sequence)+'-'
  const radius=Math.ceil(half+Math.max(2,half*.02))
  if(!singleInk(svg,defs,prefix,radius)) groupMasks(svg,defs,prefix,radius)

  // Layers puts the mask in a local defs inside the group that uses it.
  // Keep that group (and its paint order) even when the mask is shared.
  const masks=new Map<string,string>()
  for (const mask of svg.querySelectorAll('mask')) {
    if (mask.parentNode===defs) continue
    const key=mask.innerHTML
    const id=masks.get(key)
    if (!id) {
      masks.set(key,mask.id)
      continue
    }
    const local=mask.parentElement!
    local.parentElement!.setAttribute('mask','url(#'+id+')')
    local.remove()
  }

  function reference(element:Element, id:string) {
    const use=document.createElementNS(ns,'use')
    use.setAttribute('href','#'+id)
    element.replaceWith(use)
  }
  function share(selector:string) {
    const first=new Map<string,Element>()
    for (const element of svg.querySelectorAll(selector)) {
      const key=element.outerHTML
      const original=first.get(key)
      if (!original) {
        first.set(key,element)
        continue
      }
      if (!original.id) {
        original.id=prefix+defs.childElementCount
        reference(original,original.id)
        defs.append(original)
      }
      reference(element,original.id)
    }
  }
  // Share complete moving occluders, then share bare geometry across all
  // remaining instances. Paint and opacity are inherited from each use.
  svg.prepend(defs)
  share('[data-mask-instance]')
  share('path, polygon, circle, line, g[text-anchor]')
  if (!defs.childElementCount) defs.remove()
}
