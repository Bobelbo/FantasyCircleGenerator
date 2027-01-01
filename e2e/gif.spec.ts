import {test,expect} from '@playwright/test'
import {readFile} from 'node:fs/promises'

test('transparent GIF clears old frames and loops without a repeated endpoint',async({page})=>{
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click()
  await page.goto('/')
  await click('New circle')
  await page.getByLabel('Circle name').fill('Loop')
  await click('Create circle')
  await click('Petal')
  await page.getByLabel('Canvas',{exact:true}).click()
  await page.getByRole('checkbox',{name:'Spin',exact:true}).check()
  await click('Export')
  const file=page.waitForEvent('download')
  await click('Animated GIF')
  const download=await file
  expect(download.suggestedFilename()).toBe('Loop.gif')
  const bytes=await readFile(await download.path())
  expect(bytes.subarray(0,6).toString()).toBe('GIF89a')
  const stats=await page.evaluate(async base64=>{
    const data=Uint8Array.from(atob(base64),c=>c.charCodeAt(0))
    const decoder=new ImageDecoder({data,type:'image/gif'})
    await decoder.tracks.ready
    const {frameCount,repetitionCount}=decoder.tracks.selectedTrack!
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=512
    const ctx=canvas.getContext('2d')!
    const frames:{alpha:Uint8ClampedArray,ink:number,delay:number|null}[]=[]
    for(const frameIndex of [0,1,frameCount-1]){
      const {image}=await decoder.decode({frameIndex})
      ctx.clearRect(0,0,512,512)
      ctx.drawImage(image,0,0)
      const alpha=ctx.getImageData(0,0,512,512).data.filter((_,i)=>i%4===3)
      frames.push({alpha,ink:alpha.filter(v=>v>0).length,delay:image.duration})
      image.close()
    }
    decoder.close()
    const difference=(i:number)=>frames[0].alpha.filter((v,j)=>v!==frames[i].alpha[j]).length
    return {frameCount,forever:repetitionCount===Infinity,ink:frames.map(f=>f.ink),
      delay:frames[0].delay,step:difference(1),seam:difference(2)}
  },bytes.toString('base64'))
  expect(stats.forever).toBe(true)
  expect(stats.frameCount).toBe(100)
  expect(stats.delay).toBe(40000)
  expect(stats.ink[0]).toBeGreaterThan(50)
  expect(stats.ink[0]).toBeLessThan(512*512/2)
  expect(stats.ink[2]).toBeLessThan(stats.ink[0]*1.3)
  expect(stats.step).toBeGreaterThan(0)
  expect(stats.seam/stats.step).toBeGreaterThan(.65)
  expect(stats.seam/stats.step).toBeLessThan(1.35)
})

test('movement steps and explicit density and size limits',async({page})=>{
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click()
  await page.goto('/')
  await click('New circle')
  await page.getByLabel('Circle name').fill('Size')
  await click('Create circle')
  await click('Randomize All')
  const movement=page.getByRole('slider',{name:'Movement'})
  await expect(movement).toHaveAttribute('aria-valuetext','Moderate')
  for (const [i,name] of ['None','Some','Moderate','High','Ludacrist'].entries()) {
    await movement.fill(String(i))
    await expect(movement).toHaveAttribute('aria-valuetext',name)
  }
  await click('Cancel')
  await click('Petal')
  await page.getByLabel('Canvas',{exact:true}).click()
  await page.getByRole('checkbox',{name:'Spin',exact:true}).check()
  await click('Export')
  const units=page.getByLabel('Units per pixel')
  await expect(units).toHaveValue('2')
  await units.fill('0.01')
  await expect(page.getByRole('alert')).toContainText('exceeds 2048')
  await units.fill('1')
  await page.getByLabel('Preview GIF').check()
  await expect(page.locator('.raster-size')).toContainText('px')
  const size=Number(await page.locator('.raster-preview').getAttribute('width'))
  const file=page.waitForEvent('download')
  await click('Animated GIF')
  const bytes=await readFile(await (await file).path())
  expect(bytes.readUInt16LE(6)).toBe(size)
  expect(bytes.readUInt16LE(8)).toBe(size)
})

test('PNG and GIF retain identical central pixels when adding an outer stage',async({page})=>{
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click()
  const crops=new Map<string, string[]>()
  const sizes=[]
  for (const radius of [113,382]) {
    await page.goto('/')
    const base={type:'circle',guide:false,center:{x:0,y:0},radius:47.5,count:5}
    const doc={id:'center'+radius,version:1,name:'Center'+radius,nodes:[
      {...base,id:'a',name:'Thin',paint:{width:1}},
      {...base,id:'b',name:'Star',kind:'Star',radius:37,motion:{Spin:{seconds:1,phase:0,low:0,high:100,smoothing:100}}},
      {...base,id:'c',name:'Outer',radius,paint:{stroke:'#ab9234'}}
    ]}
    const file='<svg><metadata id="mcg-v1">'+JSON.stringify(doc)+'</metadata></svg>'
    await page.locator('input[type=file]').setInputFiles({name:'center.svg',mimeType:'image/svg+xml',buffer:Buffer.from(file)})
    for (const style of ['Original GIF','Retro','Engraved','Smooth']) for (const format of ['Static PNG','Animated GIF']) {
      await click('Export')
      await page.getByRole('combobox',{name:'Style',exact:true}).selectOption(style)
      const download=page.waitForEvent('download')
      await click(format)
      const bytes=await readFile(await (await download).path())
      const result=await page.evaluate(async base64=>{
        const data=Uint8Array.from(atob(base64),c=>c.charCodeAt(0))
        const image=await createImageBitmap(new Blob([data]))
        const canvas=document.createElement('canvas')
        canvas.width=canvas.height=64
        const ctx=canvas.getContext('2d')!
        ctx.drawImage(image,32-image.width/2,32-image.height/2)
        return {size:image.width,height:image.height,rgba:canvas.toDataURL(),ink:ctx.getImageData(0,0,64,64).data.filter((v,i)=>i%4===3&&v).length}
      },bytes.toString('base64'))
      expect(result.size).toBe(result.height)
      expect(result.size%2).toBe(0)
      expect(result.ink).toBeGreaterThan(80)
      expect(result.ink).toBeLessThan(600)
      sizes.push(result.size)
      const key=style==='Smooth'?style+format:style
      crops.set(key,[...crops.get(key)??[],result.rgba])
    }
  }
  expect(sizes[8]).toBeGreaterThan(sizes[0]+200)
  for (const [key,images] of crops) expect(new Set(images).size,key).toBe(1)
})
