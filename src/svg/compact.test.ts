import { afterEach, expect, test, vi } from 'vitest'
import type { Artwork, CircleNode, LineNode } from '../contracts'
import { scene } from '../core'
import { initial } from '../core/motion'
import { compactPlan } from './compact'

const star:CircleNode={type:'circle',id:'s',name:'Star',kind:'Star',guide:false,
  radius:100,count:5,center:{x:20,y:30},motion:{
    Spin:{...initial('Spin'),phase:30,reverse:true}, Pulse:{...initial('Pulse'),phase:60}}}
const doc:Artwork={version:1,id:'a',name:'A',nodes:[star]}
const group:CircleNode={...star,id:'g',kind:'Group',repeat:{mode:'mirror',count:2},motion:undefined}

test('moving hosts and a deforming line sample together while independent repeated stars remain compact',()=>{
  const host={...star,id:'h',guide:true,motion:{Orbit:initial('Orbit')}}
  const line:LineNode={id:'l',name:'Attached',type:'line',guide:false,
    start:{x:0,y:0,anchor:{hostId:'h',index:1}},end:{x:73,y:54}}
  const drawing={...doc,nodes:[group,{...star,parentId:'g'},host,line,{...star,id:'static',motion:undefined}]}
  expect(compactPlan(drawing)).toBeUndefined()
  const plan=compactPlan(drawing,undefined,{partial:true})
  expect(plan?.sampled?.nodes).toEqual([host,line])
  expect(scene(plan!.sampled!,false,.63)).toEqual(scene(drawing,false,.63).filter(i=>i.node.id==='l'))
  expect(compactPlan({...drawing,nodes:[...drawing.nodes,{...group,id:'cover',hideBelow:true}]},undefined,{partial:true})).toBeUndefined()
})

test('width and spacing locks, dependent radii and fixed crossing cuts require evaluation',()=>{
  expect(compactPlan({...doc,nodes:[{...star,lockSpacing:true}]})).toBeUndefined()
  expect(compactPlan({...doc,nodes:[{...star,lockWidth:true}]})).toBeUndefined()
  expect(compactPlan({...doc,nodes:[star,{...star,id:'b',motion:undefined,
    radiusAnchor:{hostId:'s',index:1}}]})).toBeUndefined()
  expect(compactPlan({...doc,weaves:[{ids:['s'],rule:'left',gap:1}]})).toBeUndefined()
})

// Capture authored SVG attributes without depending on a browser clock.
class ElementStub {
  attrs=new Map<string,string>()
  childNodes:ElementStub[]=[]
  constructor(public dataset:Record<string,string>={}) {}
  setAttribute(name:string,value:string) { this.attrs.set(name,value) }
  append(...nodes:ElementStub[]) { this.childNodes.push(...nodes) }
  querySelectorAll() { return [] }
}

afterEach(()=>vi.unstubAllGlobals())
function tracks(hz=0) {
  vi.stubGlobal('document',{createElementNS:()=>new ElementStub()})
  const layers=[new ElementStub({instance:'s'}),new ElementStub({maskInstance:'s'})]
  const svg={querySelectorAll:()=>layers} as unknown as SVGSVGElement
  compactPlan(doc)!.apply(svg,hz,4)
  return layers.map(layer=>{
    const [origin,rotation]=layer.childNodes
    const [translation,scale]=origin.childNodes[0].childNodes
    return {rotation:rotation.attrs,scale:scale.attrs,translation:translation.attrs}
  })
}

test('mask and paint have equal signed rotation and phase-relative scale around the evaluated center',()=>{
  const [paint,mask]=tracks()
  expect(mask).toEqual(paint)
  expect(paint.rotation.get('from')).toBe('0 20 30')
  expect(paint.rotation.get('to')).toBe('-360 20 30')
  expect(paint.translation.get('transform')).toBe('translate(-20 -30)')
  const samples=paint.scale.get('values')!.split(';').map(Number)
  for (const t of [0,.127,.5,.71,.999,1]) {
    const index=t*(samples.length-1)
    const low=Math.floor(index)
    const factor=samples[low]+(samples[Math.ceil(index)]-samples[low])*(index-low)
    const m=scene(doc,false,t*2)[0].matrix
    expect(factor*.9).toBeCloseTo(Math.hypot(m[0],m[1]),3)
  }
})

test('fixed tracks hold the same global ticks across unequal periods',()=>{
  const [{rotation,scale}]=tracks(24)
  expect(rotation.get('calcMode')).toBe('discrete')
  expect(rotation.get('keyTimes')).toBe(scale.get('keyTimes'))
  expect(rotation.get('values')!.split(';')).toHaveLength(97)
  expect(rotation.get('values')!.split(';')[24]).toBe('-90 20 30')
  expect(scale.get('values')!.split(';')[48]).toBe('1')
})

test('static children of a moving group stay in the evaluated branch',()=>{
  const parent={...group,motion:star.motion}
  const child={...star,parentId:parent.id,motion:undefined}
  expect(compactPlan({...doc,nodes:[parent,child]})).toBeUndefined()
})

test('swept bounds include the largest projected radius at peak scale',()=>{
  const plan=compactPlan(doc)!
  const layer=new ElementStub({instance:'s'}) as unknown as SVGGElement
  plan.measure(layer,{a:1,b:0,c:0,d:-2,e:0,f:0} as DOMMatrix,
    {x:20,y:30,width:3,height:4} as DOMRect,1)
  expect(plan.half(10)).toBeCloseTo(60+2*1.2/.9*6)
  expect(plan.half(100)).toBe(100)
})

test('orbiting covers and their masks rotate about the parent, not the satellite',()=>{
  vi.stubGlobal('document',{createElementNS:()=>new ElementStub()})
  const parent={...group,repeat:undefined,center:{x:7,y:-2}}
  const moon={...star,parentId:'g',hideBelow:true,motion:{Orbit:{...initial('Orbit'),phase:90}}}
  const drawing={...doc,nodes:[parent,moon]}
  const layers=[new ElementStub({instance:'g/s'}),new ElementStub({maskInstance:'g/s'})]
  compactPlan(drawing)!.apply({querySelectorAll:()=>layers} as unknown as SVGSVGElement)
  for (const layer of layers) expect(layer.childNodes[0].attrs.get('to')).toBe('360 7 -2')
  expect(compactPlan({...drawing,nodes:[parent,{...moon,scale:2}]})).toBeUndefined()
})
