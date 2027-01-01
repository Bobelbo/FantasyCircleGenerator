import { expect, test } from 'vitest'
import type { Artwork, CircleNode } from "../contracts"
import { initial } from "../core/motion"
import { gifFrames, gifSeconds } from './gif'

test('GIF timing rounds the entire cycle once and excludes its duplicate endpoint',()=>{
  for (const seconds of [1/3,8/3,4,48]) for (const fps of [24,25,30,50]) {
    const frames=gifFrames(seconds,fps)
    let elapsed=0
    for (const {time,delay} of frames) {
      if (time>=seconds || delay<20 || delay%10 || Math.abs(time-elapsed/1000)>.005)
        throw Error('Invalid GIF sample or delay')
      elapsed+=delay
    }
    expect(elapsed).toBe(Math.round(seconds*100)*10)
    expect(frames[0].time).toBe(0)
  }
})

test('symmetric spins and repeated orbits share the visible cycle without altering the drawing',()=>{
  const group:CircleNode={type:'circle',kind:'Group',name:'Array',id:'g',guide:false,
    center:{x:0,y:0},radius:0,count:8,repeat:{mode:'around',count:8}}
  const moon:CircleNode={type:'circle',name:'Moon',id:'m',parentId:'g',guide:false,
    center:{x:0,y:-100},radius:6,count:4,motion:{Orbit:{...initial('Orbit'),seconds:16}}}
  const star:CircleNode={...moon,id:'s',parentId:undefined,kind:'Star',count:8,
    center:{x:0,y:0},motion:{Spin:{...initial('Spin'),seconds:48}}}
  const doc:Artwork={version:1,id:'test',name:'Test',nodes:[group,moon,star]}
  expect(gifSeconds(doc,25)).toBe(6)
  expect(star.motion?.Spin?.seconds).toBe(48)
  expect(gifSeconds({...doc,nodes:[group,moon,{...star,hiddenEdges:[1]}]},25)).toBe(48)
  expect(gifSeconds({...doc,nodes:[{...group,repeat:{mode:'around',count:8,span:180}},moon]},25)).toBe(16)
})

import { rasterSize, thresholds, strengths, reducedPalette } from './raster'

test('raster bounds never change scale, including at the output cap',()=>{
  expect(rasterSize(2046,2)).toBe(2048)
  expect(rasterSize(2046.01,2)).toBe(2050)
  expect(rasterSize(130.25,1.5)).toBe(176)
  expect(()=>rasterSize(50,0)).toThrow()
  for (const colors of [4,8,16,32]) expect(new Set(reducedPalette(colors).map(String)).size).toBe(colors)
})

test('ordered dithering is invariant under centered whole-pixel padding',()=>{
  for(const mode of Object.keys(strengths) as (keyof typeof strengths)[]) {
    const pattern=(size:number)=>{
      const limits=thresholds(size,mode)
      return Array.from({length:16},(_,i)=>limits[((i+size/2)&3)+4*(((i>>2)+size/2)&3)])
    }
    for(const size of [234,236,238,1832]) expect(pattern(size)).toEqual(pattern(512))
  }
})
