import type { Artwork, CircleNode, RadialKind } from '../contracts'
import { choices } from '../lettering'

// Structural exercises from the 13 motif inventories in resume.md section 12.
// These small synthetic drawings are tests only. They never enter a user's library.
export const motifs: [string, number, string][] = [
  ['Amethyst',6,'polygon polygon polygon star orbits orbits ring star ring nodes'],
  ['Coal',7,'flames ring ring star rays band flames nodes'],
  ['Copper',9,'arcs bolts nodes traces polygon nodes bolts ring nodes'],
  ['Crying Obsidian',10,'spiral spiral ring ring ring ring orbits nodes arcs ring nodes'],
  ['Diamond',8,'polygon star nodes spokes polygon ring polygon nodes'],
  ['Emerald',5,'spiral spiral petals arcs ring petals ring'],
  ['Gold',12,'ring ring rays rays polygon star ring rays nodes'],
  ['Iron',4,'ticks polygon polygon polygon ring nodes ring polygon star nodes'],
  ['Lapis',4,'ticks polygon polygon ring orbits reticle polygon ring nodes'],
  ['Netherite',6,'ring ring nodes polygon polygon lattice ring ring polygon polygon'],
  ['Redstone',3,'arcs arcs traces nodes polygon polygon ring rays'],
  ['Soul',5,'flames ring ring orbits band polygon flames ring'],
  ['Star',8,'ring nodes star orbits ring band ring star star nodes'],
]

export function construct(name:string, count:number, parts:string) {
  const doc:Artwork = {name,id:name,version:1,nodes:[]}
  const center = {x:0,y:0}
  const layers = ('ring ring band ring ticks ' + parts).split(' ')
  layers.forEach((part,i) => {
    const id = 'part-' + i
    const r = 250 - i * 11
    const angle = i * 180 / count
    const base: CircleNode = {id, name:part, guide:false,type:'circle',center,rotation:angle,radius:r,count}
    if (part === 'ring') doc.nodes.push(base)
    else if (part === 'polygon') doc.nodes.push({...base,polygon:true,rounding:i%2 ? 3 : 0})
    else if (part === 'star') doc.nodes.push({...base,kind:'Star',step:count > 4 ? 2 : 1})
    else if (part === 'spiral') doc.nodes.push({...base,kind:'Spiral',turns:2})
    else if (part === 'band') doc.nodes.push({...base,kind:'Band',text:choices({ message:'',mode:'spread',size:10,traditions:['Norse'] },'ELDER'.repeat(count))})
    else {
      const times = part === 'ticks' ? count * 6 : part === 'reticle' ? 4 : count
      doc.nodes.push({...base,kind:'Group',radius:0,repeat:{mode:'around',count:times}})
      const child = {...base,id:id+'-source',parentId:id,rotation:0}
      if (['rays','spokes','ticks','reticle','lattice'].includes(part)) {
        const end = part === 'ticks' ? 8 : part === 'reticle' ? 28 : r * .7
        doc.nodes.push({ id:child.id,type:'line',parentId:id,name:part,guide:false,
          start:{x:0,y:-r},end:{x:part === 'lattice' ? r*.85 : 0,y:-r + end} })
      } else if (part === 'bolts' || part === 'traces') {
        const v = {x:0,y:0}
        doc.nodes.push({id:child.id,type:'line',parentId:id,name:part,guide:false,
          start:{x:0,y:-r},end:{x:15,y:30-r},path:{in:v,out:v,knots:[
            {point:{x:part === 'bolts' ? -10 : 0,y:15-r},in:v,out:v},
            {point:{x:15,y:15-r},in:v,out:v},
          ]}})
      } else {
        const kind: RadialKind | undefined = part === 'flames' ? 'Leaf' : part === 'petals' ? 'Petal' :
          part === 'arcs' ? 'Arc' : undefined
        const size = part === 'arcs' ? r : part === 'nodes' ? 5 : part === 'orbits' ? 16 : 54
        doc.nodes.push({...child,kind,center:{x:0,y:size-r},radius:size,span:240/count,left:12,right:part === 'flames' ? 4 : 12})
      }
    }
  })
  return doc
}
