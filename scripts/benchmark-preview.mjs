// Run against a local preview. Set HEADLESS=1 for CI, or leave the browser
// visible on the target monitor to measure its real callback cadence.
import { chromium } from 'playwright'
import { resolve } from 'node:path'
const [, , file, url='http://127.0.0.1:5173/']=process.argv
if (!file) throw Error('Pass the path to an animated editor SVG')
const browser=await chromium.launch({
  headless:process.env.HEADLESS==='1',executablePath:process.env.CHROMIUM_PATH
})
try {
  const page=await browser.newPage({viewport:{width:1400,height:880}})
  await page.goto(url)
  await page.locator('input[type=file]').setInputFiles(resolve(file))
  await page.getByRole('button',{name:'Play',exact:true}).click()
  const preview=page.getByLabel('Animation preview')
  await preview.waitFor()
  await page.waitForTimeout(500)
  const result=await preview.evaluate(async el=>{
    const frames=[]
    const first=el.querySelector('canvas')
    const state=()=>first?.isConnected ? first.style.transform : el.querySelector('svg').getCurrentTime()
    let previous=state(),updates=0
    const start=await new Promise(requestAnimationFrame)
    let now=start
    while(now-start<8000){
      const tick=await new Promise(requestAnimationFrame)
      frames.push(tick-now)
      now=tick
      const next=state()
      if(next!==previous) updates++
      previous=next
    }
    const seconds=(now-start)/1000
    frames.sort((a,b)=>a-b)
    return {
      callbackHz:frames.length/seconds,observedAnimationUpdatesPerSecond:updates/seconds,
      p95CallbackGapMs:frames[Math.floor(frames.length*.95)],
      supersampledLayers:el.querySelectorAll('canvas').length,
      fellBack:!!first && !el.querySelector('canvas')
    }
  })
  console.log(result)
} finally {
  await browser.close()
}
