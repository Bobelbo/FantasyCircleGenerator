import { expect, test } from 'vitest'
import { duplicate, transformed } from './commands'
import { evaluate, scene } from '../core'
import type { Artwork } from '../contracts'
import { resolvePaint } from '../appearance'
const doc: Artwork = {id:'a',name:'Nested',version:1,styles:{Gold:{stroke:'#fac610',opacity:.6}}, nodes:[
  { id:'g', type:'circle',kind:'Group',name:'Group',guide:false,radius:0,center:{x:0,y:0},count:1,
    styleId:'Gold',repeat:{mode:'around',count:3} },
  { id:'a',type:'circle',parentId:'g',guide:false,name:'Star',kind:'Star',count:5,radius:20,center:{x:0,y:-100} },
  { id:'b',type:'line',parentId:'g',guide:false,name:'Stem',start:{x:0,y:0,anchor:{hostId:'a',index:1}},end:{x:50,y:0} }
], weaves:[{ids:['a','b'],rule:'over',gap:3}]}

test('subtree copies retain their own links and rules', () => {
  const {doc:next,ids} = duplicate(doc,['g'],doc,'g')
  const children = next.nodes.filter(n => n.parentId === ids[0])
  expect(children).toHaveLength(2)
  expect(children[1]).toMatchObject({ start:{anchor:{hostId:children[0].id}} })
  expect(next.weaves![1].ids).toEqual(children.map(n => n.id))
  expect(scene(next).filter(i => i.node.type === 'line')).toHaveLength(6)
  expect(resolvePaint(next,children[1])).toMatchObject({stroke:'#fac610',opacity:.6})
  expect(doc.nodes).toHaveLength(3)
})

test('transforming ancestor and child once preserves source coordinates', () => {
  const next = transformed(doc,['a','g'],45,1.5,25,90)
  expect(next.nodes[1]).toEqual(doc.nodes[1])
  expect(next.nodes[0]).toMatchObject({ rotation:45,scale:1.5 })
  expect(evaluate(next)[2]).toMatchObject({start:{x:0,y:-120}})
})

test('reparenting preserves geometry across transformed group frames', async () => {
  const {reparent} = await import('./commands')
  const {transformPoint} = await import('../core')
  const parent = {...doc.nodes[0],rotation:40,scale:1.8,repeat:undefined,shift:{x:12,y:-25}}
  const star = {...doc.nodes[1],parentId:undefined}
  const before = {...doc,nodes:[parent,star]}
  const after = {...doc,nodes:[parent,reparent(before,star,parent.id)]}
  const tip = (art:Artwork) => {
    const item = scene(art).find(i => i.node.id === star.id)!
    if (item.node.type !== 'circle') throw new Error()
    return transformPoint(item.matrix,item.node.anchors[1])
  }
  expect(tip(after).x).toBeCloseTo(tip(before).x)
  expect(tip(after).y).toBeCloseTo(tip(before).y)
})
