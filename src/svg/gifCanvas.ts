import type { Artwork, Instance, Matrix } from '../contracts'
import { resolvePaint } from '../appearance'
import { outline } from '../core'
import { symbolMetrics } from '../core/symbol'
import { layout } from '../lettering'
import { masks } from './weave'

// Independent transforms leave paths, lettering and mask membership fixed.
// Reuse these across poses instead of decoding a full SVG document per frame.
export function gifCanvas(doc:Artwork, initial:Instance[], svg:SVGSVGElement, ctx:CanvasRenderingContext2D,units:number) {
  const visible=new Set(Array.from(svg.querySelectorAll<SVGGElement>('[data-instance]'),g=>g.dataset.instance))
  const items=initial.filter(s=>visible.has(s.key))
  const covers=masks(doc,items)
  const buffer=document.createElement('canvas')
  const scratch=buffer.getContext('2d',{willReadFrequently:true})!
  const painters=new Map(items.map(({node,key,matrix,opacity=1})=>{
    const paint=resolvePaint(doc,node)
    const scale=Math.hypot(matrix[0],matrix[1]) || 1
    const text=node.type==='circle' && (node.kind==='Symbol' || node.kind==='Band') ? node : undefined
    const letters=text && layout(text.lockSpacing && text.text ?
      {...text,text:{...text.text,spacing:(text.text.spacing ?? 0)/scale}} : text)
    const origin=text?.kind==='Symbol' ? symbolMetrics(text) : undefined
    const path=letters ? undefined : new Path2D(outline(node))
    const fill=(letters || node.type==='circle' && node.kind==='Dot') && paint.fill==='none' ? paint.stroke : paint.fill
    function draw(c:CanvasRenderingContext2D,m:Matrix,mask=false) {
      c.save()
      const zoom=1/units
      c.translate(c.canvas.width/2,c.canvas.height/2)
      c.scale(zoom,zoom)
      c.transform(...m)
      c.globalAlpha=mask ? 1 : opacity*paint.opacity
      c.fillStyle=mask ? 'black' : fill
      c.strokeStyle=paint.stroke
      c.lineWidth=paint.width*(letters ? .15 : 1)/(node.lockWidth ? scale : 1)
      const stroke=!mask && paint.stroke!=='none' && paint.width>0
      if (path) {
        if (mask || fill!=='none') c.fill(path)
        if (stroke) c.stroke(path)
      } else if (letters) {
        c.textAlign='center'
        c.textBaseline=origin ? 'alphabetic' : 'middle'
        c.font=letters.size+'px serif'
        for (const glyph of letters.glyphs) {
          c.save()
          c.translate(glyph.x,glyph.y)
          c.rotate(glyph.rotation*Math.PI/180)
          c.fillText(glyph.value,origin?.x ?? 0,origin?.y ?? 0)
          if (stroke) c.strokeText(glyph.value,origin?.x ?? 0,origin?.y ?? 0)
          c.restore()
        }
      }
      c.restore()
    }
    return [key,draw] as const
  }))
  return (shapes:Instance[])=>{
    const size=ctx.canvas.width
    if (buffer.width!==size || buffer.height!==size) buffer.width=buffer.height=size
    ctx.clearRect(0,0,size,size)
    const matrices=new Map(shapes.map(s=>[s.key,s.matrix]))
    for (const [key,draw] of painters) {
      const holes=covers.get(key)?.interiors
      if (!holes?.length) draw(ctx,matrices.get(key)!)
      else {
        scratch.clearRect(0,0,size,size)
        draw(scratch,matrices.get(key)!)
        scratch.globalCompositeOperation='destination-out'
        for (const hole of holes) painters.get(hole.key)?.(scratch,matrices.get(hole.key)!,true)
        scratch.globalCompositeOperation='source-over'
        ctx.drawImage(buffer,0,0)
      }
    }
  }
}
