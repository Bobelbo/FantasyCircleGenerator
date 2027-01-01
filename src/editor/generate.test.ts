import { expect, test } from 'vitest'
import { scene } from '../core'
import { compactPlan } from '../svg/compact'
import { generate, movements } from './generate'
import { activeEffects } from '../core/motion'

const settings = {seed:'LUNA4327',stages:4,complexity:60,movement:'Moderate'} as const
const names = (doc:ReturnType<typeof generate>)=>doc.nodes.filter(n=>!n.parentId).map(n=>n.name)

test('the reference composition is repeatable across density and motion changes',()=>{
  const doc=generate(settings)
  expect(generate(settings)).toEqual(doc)
  expect(names(doc).slice(1)).toEqual(['Stage 2 · Twin orbits','Stage 3 · Nested polygons','Stage 4 · Halo'])
  const sparse=generate({...settings,complexity:0})
  const dense=generate({...settings,complexity:100})
  expect(names(sparse)).toEqual(names(dense))
  expect(dense.nodes.length).toBeGreaterThan(sparse.nodes.length)
  let previous=0
  for (const movement of movements) {
    const art=generate({...settings,movement})
    expect(names(art)).toEqual(names(doc))
    const effects=activeEffects(art)
    expect(effects.length).toBeGreaterThanOrEqual(previous)
    previous=effects.length
    if (movement==='None') expect(previous).toBe(0)
    else expect(compactPlan(art)).toBeDefined()
    for (const {effect} of effects) expect(effect.seconds).toBeGreaterThanOrEqual(8)
  }
})

test('orbital designs can occur in any slot and use both open and masked layers',()=>{
  const slots=new Set<number>()
  const covers=new Set<boolean>()
  let symbols=0
  for(let i=0;i<120;i++) {
    const doc=generate({...settings,seed:String(i),stages:6})
    const ids=doc.nodes.filter(n=>!n.parentId).map(n=>n.id)
    for(const node of doc.nodes) {
      if(node.name==='Orbiting circles'){
        slots.add(ids.indexOf(node.parentId!))
        covers.add(!!node.hideBelow)
      }
      if(node.type==='circle' && node.kind==='Symbol') symbols++
    }
    expect(scene(doc,false,0).truncated).toBeFalsy()
  }
  expect(slots.size).toBe(6)
  expect(covers.size).toBe(2)
  expect(symbols).toBeGreaterThan(0)
})
