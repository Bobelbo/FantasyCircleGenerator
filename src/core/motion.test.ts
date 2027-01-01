import { expect, test } from 'vitest'
import type { Artwork, CircleNode, LineNode } from '../contracts'
import { evaluate, scene, transformPoint } from './index'
import { initial, playbackDoc, synchronized } from './motion'
import { timing } from '../svg/export'

const a:CircleNode={id:'a',name:'East',type:'circle',guide:true,center:{x:100,y:0},radius:10,count:4,
  motion:{Orbit:{...initial('Orbit'),seconds:4}}}
const b:CircleNode={...a,id:'b',name:'West',center:{x:-100,y:0},motion:{Orbit:{...initial('Orbit'),seconds:8,reverse:true}}}
const endpoint=(hostId:string)=>({x:0,y:0,anchor:{hostId,index:0}})
const line:LineNode={type:'line',name:'Bridge',id:'l',guide:false,start:endpoint('a'),end:endpoint('b')}
const path:LineNode={...line,id:'p',path:{in:{x:-20,y:10},out:{x:20,y:10},knots:[]}}
const doc:Artwork={id:'test',name:'Test',version:1,nodes:[line,path,a,b]}
test('animated attachments between separately orbiting guides resolve before paint and close exactly',()=>{
  const [l,p]=evaluate(doc,1,false)
  for (const n of [l,p]) {
    expect(n).toMatchObject({start:{x:expect.closeTo(0),y:100},end:{x:expect.closeTo(-Math.sqrt(5000)),y:expect.closeTo(Math.sqrt(5000))}})
  }
  expect(p).toMatchObject({path:path.path})
  expect(scene(doc,false,8)).toEqual(scene(doc,false,0))
  expect(timing(doc).seconds).toBe(8)
  expect(evaluate(doc)[0]).toMatchObject({start:{x:100,y:0}})
})
test('shared motion applies once and group flash multiplies child flash',()=>{
  const group:CircleNode={...a,kind:'Group',id:'g',center:{x:0,y:0},guide:false,
    motion:{Spin:initial('Spin'),Pulse:initial('Pulse'),Flash:{...initial('Flash'),low:50}}}
  const child={...a,guide:false,parentId:'g',motion:{Flash:{...initial('Flash'),low:50}}}
  const drawing={...doc,nodes:[child,group,{...line,parentId:'g',end:endpoint('a')}],
    weaves:[{ids:['a','l'],gap:4,rule:'over' as const}]}
  const [,shape,link]=scene(drawing,false,1)
  expect(shape.opacity).toBe(.25)
  expect(transformPoint(shape.matrix,child.center)).toMatchObject({x:expect.closeTo(0),y:120})
  expect(link.node).toMatchObject({start:{x:100,y:0}})
  expect(playbackDoc(drawing)).toBe(drawing)
  expect(playbackDoc({...drawing,nodes:[...drawing.nodes.slice(1),a]}).weaves).toEqual([])
})
test('timing limits offer synchronization without mutating the drawing',()=>{
  const original={...doc,nodes:[a,{...b,motion:{Orbit:{...initial('Orbit'),seconds:7.99}}}]}
  expect(()=>timing(original)).toThrow(/West/)
  expect(timing(synchronized(original,8)).seconds).toBe(8)
  expect(original.nodes[1].motion?.Orbit?.seconds).toBe(7.99)
})

test('fixed SVG cadence supports 24 through 240 Hz and preserves the loop length',()=>{
  for (const rate of [24,60,144,240]) {
    const {times,seconds}=timing(doc,rate)
    expect(times).toHaveLength(rate*seconds+1)
    expect(times[1]*seconds).toBeCloseTo(1/rate)
    expect(times.at(-1)).toBe(1)
  }
  expect(()=>timing(doc,241)).toThrow()
})

test('legacy and explicit scale pulses multiply local scale about the pivot', () => {
  for (const target of [undefined, 'scale'] as const) {
    const node = {...a, scale: 2, motion: {Pulse: {...initial('Pulse'), target}}}
    const drawing = {...doc, nodes: [node]}
    const tip = (time?: number) => transformPoint(scene(drawing,true,time)[0].matrix, {x:110,y:0})
    expect([0,.5,1,2].map(t => tip(t).x)).toEqual([116,120,124,116])
    expect(tip()).toEqual({x:120,y:0})
  }
})

test('signed rotation pulse adds to resting group angle and phased reverse spin', () => {
  const group: CircleNode = {...a, kind:'Group', rotation:90, motion:{
    Spin:{...initial('Spin'), reverse:true, phase:90},
    Pulse:{...initial('Pulse'), target:'rotation', low:-90, high:90},
  }}
  const drawing = {...doc, nodes:[group]}
  const tip = (time?: number) => transformPoint(scene(drawing,true,time)[0].matrix, {x:110,y:0})
  expect(tip(0)).toMatchObject({x:expect.closeTo(100),y:expect.closeTo(-10)})
  expect(tip(1)).toMatchObject({x:expect.closeTo(110),y:expect.closeTo(0)})
  expect(tip(2)).toMatchObject({x:expect.closeTo(100),y:expect.closeTo(10)})
  expect(tip()).toMatchObject({x:expect.closeTo(100),y:expect.closeTo(10)})
})

test('signed offset precedes orbit and follows the parent frame once across links', () => {
  const group: CircleNode = {...a, kind:'Group', center:{x:10,y:0}, rotation:90, scale:2, motion:{}}
  const child = {...b, parentId:a.id, center:{x:30,y:0}, motion:{
    Orbit:{...initial('Orbit'),phase:90,reverse:true,seconds:2},
    Pulse:{...initial('Pulse'),target:'offset' as const,bearing:90,low:-10,high:10},
  }}
  const drawing = {...doc,nodes:[group,child,{...line,start:endpoint('b')}]}
  for (const [time,x] of [[0,30],[1,-50],[2,30]]) {
    const [,host,link] = scene(drawing,true,time)
    const point = {x:expect.closeTo(x),y:expect.closeTo(0)}
    expect(transformPoint(host.matrix, child.center)).toMatchObject(point)
    expect(link.node).toMatchObject({start:point})
  }
  expect(scene(drawing)[2].node).toMatchObject({start:{x:expect.closeTo(10),y:40}})
})

test('opacity pulse multiplies inherited flash and preserves weave crossings', () => {
  const group: CircleNode = {...a,kind:'Group',motion:{Flash:{...initial('Flash'),low:50,high:50}}}
  const child = {...b,parentId:a.id,motion:{
    Flash:{...initial('Flash'),low:80},
    Pulse:{...initial('Pulse'),target:'opacity' as const,low:20,high:100},
  }}
  const drawing = {...doc,nodes:[group,child,{...line,parentId:a.id,start:endpoint('b')}],
    weaves:[{ids:['b','l'],gap:4,rule:'over' as const}]}
  expect(playbackDoc(drawing)).toBe(drawing)
  expect([0,1,2].map(t => scene(drawing,true,t)[1].opacity)).toEqual([.1,.4,.1])
  expect(scene(drawing)[1].opacity).toBe(1)
})
