import { expect, test } from 'vitest'
import { frameGate, refreshStride } from './clock'

test.each([24,60,90,120,144,165,240])('follows %i Hz callbacks up to the library and editor caps',display=>{
  for (const rate of [60,144]) {
    const due=frameGate(rate)
    const count=Array.from({length:display*10},(_,i)=>i*1000/display).filter(due).length
    expect(count).toBe(Math.min(rate,display)*10)
  }
})

test.each([60,144])('timestamp jitter does not drop frames at the %i Hz boundary',rate=>{
  const due=frameGate(rate)
  for (let i=0;i<rate*10;i++) {
    const jitter=.28*Math.cos(i*1.6)
    expect(due(i*1000/rate+jitter)).toBe(true)
  }
})

test('rotating layers use uniform refresh spacing above their cap',()=>{
  expect(refreshStride(1000/144,60)).toBe(3)
  expect(refreshStride(1000/144,144)).toBe(1)
  expect(refreshStride(1000/240,144)).toBe(2)
  expect(refreshStride(16.6,60)).toBe(1)
})
