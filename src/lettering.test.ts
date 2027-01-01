import { expect, test } from 'vitest'
import { choices, fit, layout, unmatched } from './lettering'
import type { CircleNode, Lettering } from './contracts'

const base: Lettering = {message:'',size:28,mode:'spread',traditions:['Norse']}
const band: CircleNode = {id:'b',name:'Band',type:'circle',kind:'Band',count:12,guide:false,center:{x:0,y:0},radius:45}
test('glyph choices and manual replacements survive shifting text and shuffle', () => {
  const text = choices(base,'ABC')
  text.glyphs![1] = '☉'
  text.manual = [1]
  const edited = choices(text,'QABC',true)
  expect(edited.glyphs![2]).toBe('☉')
  expect(edited.manual).toEqual([2])
  expect(unmatched(edited)).toEqual(['Q'])
})
test('spread avoids the seam, fit preserves span and compact repeats', () => {
  const text = choices(base,'ABCDE')
  const positions = layout({...band,text})
  expect(new Set(positions.glyphs.map(g => g.rotation)).size).toBe(5)
  text.span = 90
  expect(layout({...band,text}).overlap).toBe(true)
  text.size = fit({...band,text})
  expect(layout({...band,text}).overlap).toBe(false)
  expect(layout({...band,text:{...text,span:360,mode:'compact'}}).glyphs.length).toBeGreaterThan(5)
})
