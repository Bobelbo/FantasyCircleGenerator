import type { Artwork, CircleNode } from '../contracts'
import { initial } from '../core/motion'
import { symbols } from '../lettering'

const levels = {
  None: [0, 0, [1]],
  Some: [.2, .3, [24, 48]],
  Moderate: [.45, .6, [16, 24, 48]],
  High: [.75, .9, [12, 16, 24]],
  Ludacrist: [1, 1, [8, 12, 16, 24]],
} as const
export type Movement = keyof typeof levels
export const movements = Object.keys(levels) as Movement[]
export interface Settings { seed:string, stages:number, complexity:number, movement:Movement }

function stream(seed:string) {
  let state = 2166136261
  for (const c of seed) state = Math.imul(state ^ c.codePointAt(0)!, 16777619)
  return () => {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

const cores = ['Sunburst','Twin seals','Bloom','Vortex','Compass','Mandala','Pentacle',
  'Oculus','Trinity','Rose window','Octagram','Prism','Eclipse','Lotus','Astrolabe'] as const
const variants = ['Diamond court','Solar crowns','Lunar chain','Compass roses','Prism wheels','Eclipse pairs'] as const
const orbits = [...variants.slice(0,4),'Twin orbits','Orbital seals',...variants.slice(4)]
const ornaments = ['Diamonds','Moons','Beads','Rays','Petals','Leaves','Arches','Runes',
  'Chevrons','Stars','Satellites','Lenses','Dashes','Sparks','Shields','Crosses']
const structures = ['Great star','Crossed squares','Polygon seal','Square','Star lattice','Nested polygons']
const borders = ['Crown','Clock','Chain','Script','Halo']

export function generate({seed, stages, complexity, movement}: Settings): Artwork {
  if (!Number.isInteger(stages) || stages<1 || stages>12 || !Number.isInteger(complexity)
    || complexity<0 || complexity>100 || !seed.trim()) throw Error('Invalid circle settings')
  const random = stream(seed)
  const motion = stream(seed + '/motion')
  const pick = <T,>(items:readonly T[], rng=random) => items[Math.floor(rng()*items.length)]
  const [min,max,periods] = levels[movement]
  const remaining = Array.from({length:stages},(_,i)=>i)
  const moving = new Set<number>()
  const target = movement==='None' ? 0 : Math.max(1,Math.round(stages*(min+motion()*(max-min))))
  while (moving.size<target) moving.add(remaining.splice(Math.floor(motion()*remaining.length),1)[0])
  const doc:Artwork = {version:1,id:'preview',name:'Random circle',nodes:[]}
  const d = complexity/100
  const family = pick([3,4,5,6,7,8])
  const n = family<5 ? family*2 : family
  // Every family has a nonzero weight in every slot. Separate streams keep
  // density, animation and local detailing from reshuffling the layout.
  const layout = stream(seed+'/layout')
  const choose = stream(seed+'/stages')
  const pools: readonly (readonly string[])[] = [cores, ornaments, structures, borders, orbits]
  const recipes:string[] = []
  for (let i=0;i<stages;i++) {
    const weights = !i ? [78,4,9,2,7] : i===stages-1 ? [4,15,15,45,21] : [5,18,32,10,35]
    const odds = pools.map((pool,j)=>weights[j]*(pool.includes(recipes[i-1]) ? .4 : 1))
    let ticket = layout()*odds.reduce((sum,w)=>sum+w,0)
    const pool = pools[odds.findIndex(w=>(ticket-=w)<0)]
    const fresh = pool.filter(name=>!recipes.includes(name))
    recipes.push(pick(fresh.length ? fresh : pool,choose))
  }
  const isFrame = (name:string)=>structures.includes(name) || orbits.includes(name)
  const weights = remainingWidths()
  function remainingWidths() {
    const widths = Array.from({length:stages-1},(_,i)=>(isFrame(recipes[i+1]) ? 1.6 : .65)+random()*.35)
    const core = stages===1 ? 300 : 66+110/stages
    const total = widths.reduce((a,b)=>a+b,0)
    return [core,...widths.map(w=>w*(300-core)/total)]
  }
  const ink = pick(['#c6afff','#aaddff','#ffcf90','#99ebd5','#ffb7d9'])
  const runes = symbols('Norse')
  let edge = 0, direction = motion()<.5
  const next = ()=> 'generated-'+doc.nodes.length
  weights.forEach((width,i)=>{
    const outer = edge+width
    const gap = Math.min(width*.18, 7-4*d)
    const a = edge+gap, b = outer-gap, mid = (a+b)/2, half = (b-a)/2
    edge = outer
    const detail = stream(seed+'/detail/'+i)
    const recipe = recipes[i]
    const central = cores.some(c=>c===recipe)
    const dense = d*.5 + Math.min(stages/12,1)*.3 + (width<36?.2:0)
    const structural = isFrame(recipe)
    const stage:CircleNode = {type:'circle',kind:'Group',radius:0,count:n,center:{x:0,y:0},
      id:next(),guide:false,name:`Stage ${i+1} · ${recipe}`,collapsed:true,
      paint:{width:Math.min(2.4,width*.065,2.6-d),stroke:i%3===1 ? ink : '#f6f3ff'}}
    doc.nodes.push(stage)
    let parent = stage.id
    const add = (name:string,radius:number,options:Partial<CircleNode>={}) => {
      const node:CircleNode = {type:'circle',id:next(),parentId:parent,name,guide:false,
        center:{x:0,y:0},radius,count:n,...options}
      doc.nodes.push(node)
      return node
    }
    const array = (count:number,start=0)=>add('Radial repeat',0,{kind:'Group',repeat:{mode:'around',count,start}}).id
    const arcs = (r:number,count:number,span:number,start=0)=>add('Arc',r,
      {parentId:array(count,start),kind:'Arc',span:span/count})
    const copies = n*Math.min(5,1+Math.floor(d*mid/Math.max(24,width)))
    const size = Math.min(half*.83,mid*(recipe==='Chain'?1.65:2.4)/copies)
    const at = {x:0,y:-mid}
    const orbiters:CircleNode[] = []
    let rotor:CircleNode | undefined
    let accent:CircleNode | undefined
    let secondary:CircleNode | undefined
    if (central) {
      // Outside the center, repeat a miniature of the same motif around the rim.
      if (i) {
        const ring = array(family)
        parent = add('Medallion',0,{kind:'Group',parentId:ring,shift:at}).id
      }
      const outerRadius = i ? Math.min(half,mid*2.5/family) : outer
      const r = i ? outerRadius*.87 : b*.91
      const polygon = (rotation:number)=>add('Seal',r,{polygon:true,rotation,count:recipe==='Twin seals'?family:n})
      switch (recipe) {
        case 'Oculus':
          rotor = arcs(.8*r,n,215)
          add('Iris',.58*r,{polygon:true,rotation:180/n})
          add('Pupil',.32*r)
          break
        case 'Trinity': case 'Rose window': {
          const count = recipe==='Trinity'?3:n
          const radius = recipe==='Trinity'?.53:.405
          add('Lobe',r*radius,{center:{x:0,y:-r*(1-radius)},parentId:array(count)})
          rotor = arcs(.94*r,count,190)
          break
        }
        case 'Octagram':
          rotor = add('Square',r,{polygon:true,count:4})
          add('Diamond',r,{polygon:true,count:4,rotation:45})
          break
        case 'Prism':
          rotor = add('Triangle',r,{polygon:true,count:3})
          add('Inverted triangle',r*.5,{polygon:true,count:3,rotation:60})
          break
        case 'Eclipse':
          add('Disc',.71*r,{center:{x:-.2*r,y:0}})
          add('Shadow',.62*r,{center:{x:.28*r,y:0},hideBelow:true})
          rotor = arcs(r,2,225)
          break
        case 'Lotus':
          add('Leaf',.72*r,{kind:'Leaf',parentId:array(n),center:{x:0,y:-r*.27},left:r*1.65/n,right:r*.6/n})
          rotor = arcs(.32*r,n,200)
          break
        case 'Astrolabe':
          add('Track',.76*r)
          rotor = add('Pointer',r,{kind:'Star',step:1,count:4,inner:r*.15})
          add('Bearing',.085*r,{kind:'Dot',parentId:array(n,180/n),center:{x:0,y:-.76*r}})
          break
        case 'Twin seals': {
          rotor = polygon(0)
          const twin = polygon(180/family)
          if (!i && d>.5 && !moving.size) doc.weaves=[{ids:[rotor.id,twin.id],rule:'alternate',gap:5}]
          break
        }
        case 'Bloom': case 'Mandala':
          add('Petal',r,{parentId:array(n),kind:'Petal',left:r*2/n,right:r*2/n})
          rotor = add('Inner star',r*(recipe==='Bloom'?.42:.8),{kind:'Star',inner:r*.2,step:1})
          break
        case 'Vortex':
          rotor = add('Spiral',r,{kind:'Spiral',turns:1+d*2,parentId:array(family)})
          break
        case 'Pentacle':
          rotor = add('Star seal',r,{kind:'Star',step:2})
          break
        default:
          rotor = add('Star',r,{kind:'Star',inner:r*(recipe==='Compass'?.32:.63),step:1,
            count:recipe==='Compass'?n:n*2})
      }
      const heart = detail()<.2
      if (heart) add('Heart',r*.13,{kind:'Dot',paint:{stroke:ink}})
      if (heart && d>.32) add('Inner rim',r*.23)
      if (d>.68 && ['Compass','Sunburst','Twin seals','Pentacle'].includes(recipe))
        add('Facets',r*.65,{polygon:true,rotation:180/n})
      add('Core rim',outerRadius)
      parent=stage.id
    } else if (structural) {
      const square = recipe.includes('square') || recipe==='Square'
      const points = square ? 4 : family
      const angle = pick([0,90/points,180/points])
      const previous = outer-width
      const polygon = (radius:number,rotation:number)=>add('Polygon',radius,{polygon:true,count:points,rotation})
      const star = (rotation:number)=>add('Great star',b,{kind:'Star',step:1,count:n,
        inner:Math.max(previous*.72,b*(.38+.22*d)),rotation})
      if (orbits.includes(recipe)) {
        // An open frame passes behind the seals. Repeating a single moving
        // source keeps every outline and its ornament on the same orbit.
        const r = Math.min(half*.93,mid*Math.sin(Math.PI/points)*.7)
        const solar = recipe==='Solar crowns'
        const diamond = recipe==='Diamond court'
        const lunar = recipe==='Lunar chain'
        const compass = recipe==='Compass roses'
        const prism = recipe==='Prism wheels'
        const eclipse = recipe==='Eclipse pairs'
        secondary = solar || compass
          ? add('Star frame',mid,{kind:'Star',step:1,inner:mid-r,count:points,rotation:angle})
          : polygon(mid,angle)
        if (diamond || prism) polygon(mid,angle+180/points)
        if (lunar || eclipse) add('Inner track',mid-r*.55,{paint:{width:1}})
        add('Orbit path',mid,{paint:{width:1}})
        const lettered = detail()<.56 && r>=7
        const seals = add('Orbiting circles',0,{kind:'Group',hideBelow:lettered || detail()<.36+.58*dense,
          repeat:{mode:'around',count:points,start:angle}})
        const local = {parentId:seals.id,center:at}
        orbiters.push(add('Seal',r,diamond ? {...local,polygon:true,count:4} : local))
        if (d>.35) orbiters.push(add('Inner rim',r*(diamond?.62:.8),local))
        if (lettered) {
          const glyph = pick(runes,detail)
          const size = r*(diamond ? .92 : 1.18)
          orbiters.push(add('Sigil',size,{...local,kind:'Symbol',
            text:{message:glyph,glyphs:[glyph],mode:'spread',size,traditions:['Norse']}}))
          if (d>.72 && !diamond) orbiters.push(add('Cartouche',r*.68,{...local,polygon:true,count:n}))
        } else if (prism || diamond) {
          const sides=prism?3:4
          for (const rotation of [0,180/sides]) orbiters.push(add('Facet',r*(prism?.65:.53),
            {...local,polygon:true,count:sides,rotation}))
        } else if (lunar || eclipse) {
          for (const sign of [-1,1]) orbiters.push(add('Lens',r*.43,
            {...local,center:{x:sign*r*.22,y:-mid}}))
        } else {
          orbiters.push(add('Emblem',r*(solar || compass?.65:.59),{...local,kind:'Star',count:solar?12:compass?4:n,
            step:1,inner:r*(solar?.41:compass?.14:.26)}))
          if (solar || compass) orbiters.push(add('Hub',r*.2,local))
        }
        if (recipe!=='Orbital seals') {
          const small = add('Small moons',0,{kind:'Group',hideBelow:detail()<dense,showThrough:[seals.id],
            repeat:{mode:'around',count:points,start:angle+180/points}})
          const moon = {parentId:small.id,center:{x:0,y:-(mid-r*.34)}}
          orbiters.push(add('Moon',r*(eclipse?.61:.42),solar || prism ? {...moon,polygon:true,count:solar?4:6} : moon))
          if (lunar || eclipse || compass) orbiters.push(add('Moon seal',r*(eclipse?.46:.3),
            {...moon,polygon:true,count:compass?4:points}))
          else orbiters.push(add('Pearl',r*.13,{...moon,kind:'Dot'}))
          if (diamond || lunar || solar) {
            const outerMoon = {parentId:small.id,center:{x:0,y:-(mid+r*.62)}}
            orbiters.push(add('Satellite',r*.28,outerMoon))
          }
        }
      } else {
        if (recipe.includes('star') || recipe==='Star lattice') {
          rotor = star(angle)
          if (recipe==='Star lattice') secondary = star(angle+180/n)
        } else {
          rotor = polygon(b,angle)
          if (recipe==='Crossed squares') secondary = polygon(b,angle+45)
          if (recipe==='Nested polygons') secondary = polygon(b*.83,angle+180/points)
          if (recipe==='Polygon seal') add('Circumcircle',b)
        }
        // Only cut this stage's own lines. Earlier stage groups stay visible.
        const reach = rotor.inner ?? b*Math.cos(Math.PI/points)
        if (i && reach<previous*.94 && detail()<dense*.8)
          add('Center window',previous*.88,{hideBelow:true,paint:{width:1}})
        if (d>.52) orbiters.push(add('Tip',Math.min(half*.25,5),{kind:'Dot',
          parentId:array(rotor.count,angle),center:{x:0,y:-b}}))
      }
    } else if (recipe==='Script' || recipe==='Runes') {
      const font = Math.min(half*1.42,34)
      const length = n*Math.max(1,Math.floor(Math.min(96,mid*4.2/font)*(.48+.52*d)/n))
      const glyphs = Array.from({length},()=>pick(runes))
      rotor = add('Inscription',mid,{kind:'Band',text:{size:font,mode:'spread',
        traditions:['Norse'],message:glyphs.join(''),glyphs}})
      add('Inner rim',a)
    } else if (['Arches','Dashes','Halo'].includes(recipe)) {
      rotor = arcs(mid,copies,recipe==='Dashes'?135:270)
      rotor.paint={width:Math.min(half,5)}
      if (recipe==='Halo' || d>.6) secondary = arcs(a,copies,180,180/copies)
    } else {
      const count = ['Clock','Rays','Beads'].includes(recipe) ? Math.min(64,copies*2) : copies
      const start = pick([0,180/count])
      const parentId = array(count,start)
      const local = {parentId,center:at}
      const dot = (radius:number)=>add('Bead',radius,{...local,kind:'Dot'})
      const line = (x:number,y:number,u:number,v:number)=>doc.nodes.push({id:next(),parentId,
        type:'line',guide:false,name:'Ray',start:{x,y:y-mid},end:{x:u,y:v-mid}})
      switch (recipe) {
        case 'Clock': case 'Rays': case 'Crosses':
          line(0,-half,0,half)
          if (recipe==='Crosses') line(-size,0,size,0)
          if (recipe==='Clock') add('Hour',half*.18,{parentId:array(n),center:at,kind:'Dot'})
          break
        case 'Chevrons':
          line(-size,size,0,-size)
          line(size,size,0,-size)
          break
        case 'Petals': case 'Leaves': case 'Lenses':
          add('Blade',2*half,{parentId,center:{x:0,y:-a},kind:recipe==='Petals'?'Petal':'Leaf',
            left:size,right:recipe==='Leaves'?size*.24:size})
          break
        case 'Stars': case 'Sparks':
          accent = add('Spark',size,{...local,kind:'Star',step:1,inner:size*.43,count:recipe==='Stars'?n:4})
          break
        case 'Beads': accent = dot(size*.33); break
        case 'Diamonds': case 'Shields': case 'Crown':
          accent = add('Gem',size,{...local,polygon:true,count:recipe==='Diamonds'?4:recipe==='Crown'?3:6})
          if (d>.5) dot(size*.15)
          break
        default:
          accent = add('Moon',size,local)
          if (recipe==='Satellites') dot(size*.28)
          if (recipe==='Chain') add('Link',size*.63,{parentId:array(count,start+180/count),center:at,polygon:true,count:4})
      }
    }
    if (i && !structural && (d>.47 || i===stages-1)) add('Outer rim',outer)
    if (!structural && d>.78) add('Filigree',outer-gap*.74,{paint:{width:.8,stroke:ink}})
    // Keep moving arrays compact for SVG export by spinning the arc inside a static repeat.
    if (!rotor && !accent && !orbiters.length) rotor = arcs(b,n,190)
    if (moving.has(i)) {
      const seconds = pick<number>(periods,motion)
      const phase = Math.floor(motion()*360)
      if (secondary && (movement==='High' || movement==='Ludacrist')) {
        secondary.motion={Spin:{...initial('Spin'),seconds:seconds===24?16:24,phase:0,reverse:!direction}}
      }
      if (rotor || orbiters.length) {
        for (const node of orbiters) node.motion={Orbit:{...initial('Orbit'),seconds,phase,reverse:direction}}
        if (rotor) rotor.motion={Spin:{...initial('Spin'),seconds,phase,reverse:direction}}
        direction = !direction
      } else if (accent) {
        accent.motion={Pulse:{...initial('Pulse'),seconds,phase,target:'scale',low:68,high:110}}
      }
    }
  })
  return doc
}
