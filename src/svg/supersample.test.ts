import { expect, test } from 'vitest'
import { playbackBudget } from './supersample'

test.each([60,90,120,144])('steady %i Hz survives jitter, a pause and isolated stalls',rate=>{
  const check=playbackBudget(144)
  let t=0
  for(let i=0;i<120;i++){
    t+=1000/rate+(i===40?300:i===60?13:0)
    expect(check(t+.2*Math.cos(i),.4)).toBe(false)
  }
})

test('sustained missed refreshes and expensive updates each trigger fallback',()=>{
  for (const [delta,cost] of [[14,.1],[7,5]]) {
    const check=playbackBudget(144)
    for(let i=1;i<=24;i++) expect(check(i*7,.1)).toBe(false)
    for(let i=1;i<=5;i++) expect(check(168+delta*i,cost)).toBe(false)
    expect(check(168+delta*6,cost)).toBe(true)
  }
})
