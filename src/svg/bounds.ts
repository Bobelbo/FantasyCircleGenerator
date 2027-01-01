import type { CompactPlan } from './compact'

export function extent(svg: SVGSVGElement, plan?:CompactPlan) {
  let half = 0
  for (const layer of svg.querySelectorAll<SVGGElement>('g[data-instance]')) {
    const m = layer.transform.baseVal.consolidate()?.matrix
    if (!m) continue
    const box = layer.getBBox()
    const {x,y,width,height} = box
    const stroke = Number(layer.firstElementChild?.getAttribute('stroke-width') ?? 0)
    const margin = stroke * Math.hypot(m.a,m.b) * 2
    plan?.measure(layer,m,box,margin)
    // Animated lettering may cover only part of a circle at rest. Bound
    // the full sweep of each glyph about the band's local center.
    const rotation=layer.querySelector('animateTransform[type="rotate"]')
    if (rotation) {
      const [,cx,cy]=rotation.getAttribute('from')!.split(' ').map(Number)
      const center=Math.max(Math.abs(m.a*cx+m.c*cy+m.e),Math.abs(m.b*cx+m.d*cy+m.f))
      for (const glyph of layer.querySelectorAll('text')) {
        const g=glyph.transform.baseVal.consolidate()?.matrix
        if (!g) continue
        const box=glyph.getBBox()
        for (const u of [box.x,box.x+box.width]) for (const v of [box.y,box.y+box.height]) {
          const radius=Math.hypot(g.a*u+g.c*v+g.e-cx,g.b*u+g.d*v+g.f-cy)
          half=Math.max(half,center+radius*Math.hypot(m.a,m.b)+margin)
        }
      }
    }
    for (const u of [x,x+width]) for (const v of [y,y+height]) {
      half = Math.max(half, Math.abs(m.a*u+m.c*v+m.e)+margin, Math.abs(m.b*u+m.d*v+m.f)+margin)
    }
  }
  return half
}
export function square(half: number) {
  const h = Math.ceil(half + Math.max(2, half * .02))
  return [-h,-h,2*h,2*h].join(' ')
}
