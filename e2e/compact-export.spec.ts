import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('animated SVG reuses repeated mask geometry and keeps independent motion native',async({page})=>{
  await page.goto('/')
  const base={type:'circle',guide:false,center:{x:0,y:0},radius:180,count:8}
  const effect={seconds:4,phase:0,low:0,high:100,smoothing:100}
  const cover={...base,id:'group',name:'Cover',kind:'Group',hideBelow:true,repeat:{mode:'around',count:4}}
  const petal={...base,id:'p',parentId:'group',name:'Petal',kind:'Petal',center:{x:0,y:-100},radius:36,
    motion:{Spin:{...effect,reverse:true},Pulse:{...effect,phase:90,low:80,high:120}}}
  const doc={id:'masked',version:1,name:'Masked petals',nodes:[
    {...base,id:'a',name:'Ground'},{...base,id:'b',name:'Ring',radius:110},cover,petal,
  ]}
  const file='<svg><metadata id="mcg-v1">'+JSON.stringify(doc)+'</metadata></svg>'
  await page.locator('input[type=file]').setInputFiles({name:'petals.svg',mimeType:'image/svg+xml',buffer:Buffer.from(file)})
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click()
  await click('Export')
  const download=page.waitForEvent('download')
  await click('Animated SVG')
  const data=await readFile(await (await download).path(),'utf8')
  await page.goto('data:image/svg+xml,'+encodeURIComponent(data))
  await expect(page.locator('mask')).toHaveCount(1)
  await expect(page.locator('[mask] [data-node-id="a"], [mask] [data-node-id="b"]')).toHaveCount(2)
  await expect(page.locator('path')).toHaveCount(1)
  await expect(page.locator('mask use')).toHaveCount(4)
  await expect(page.locator('[data-node-id="p"] use')).toHaveCount(4)
  await expect(page.locator('animateTransform[type="rotate"][to^="-360"]')).toHaveCount(8)
  const samples=await page.evaluate(()=>{
    const svg=document.documentElement as unknown as SVGSVGElement
    svg.pauseAnimations()
    return [0,1,3,4].map(t=>{
      svg.setCurrentTime(t)
      const shape=document.querySelector<SVGUseElement>('[data-node-id="p"] use')!
      const m=shape.getCTM()!
      return [m.a,m.b]
    })
  })
  const unit=samples[0][0]
  expect(unit).toBeGreaterThan(0)
  expect(samples[1][1]/unit).toBeCloseTo(-1.2,3)
  expect(samples[2][1]/unit).toBeCloseTo(.8,3)
  expect(samples[3][0]/unit).toBeCloseTo(1,3)
})

test('a sampled bridge keeps an unrelated spinning branch on its own clock',async({page})=>{
  await page.goto('/')
  const effect={seconds:4,phase:0,low:0,high:100,smoothing:100}
  const host={type:'circle',name:'East',id:'a',guide:true,center:{x:100,y:0},count:8,radius:10,motion:{Orbit:effect}}
  const end=(hostId:string)=>({x:0,y:0,anchor:{hostId,index:0}})
  const path={type:'line',id:'p',name:'Bridge',guide:false,start:end('a'),end:end('b'),
    path:{in:{x:-30,y:10},out:{x:20,y:40},knots:[]}}
  const petal={...host,id:'wheel',name:'Wheel',guide:false,kind:'Petal',motion:{Spin:{...effect,seconds:7,reverse:true}}}
  const doc={id:'mixed',name:'Mixed',version:1,nodes:[host,petal,{...host,id:'b',center:{x:-100,y:0},motion:{}},path]}
  const file='<svg><metadata id="mcg-v1">'+JSON.stringify(doc)+'</metadata></svg>'
  await page.locator('input[type=file]').setInputFiles({name:'mixed.svg',mimeType:'image/svg+xml',buffer:Buffer.from(file)})
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click()
  await click('Export')
  const download=page.waitForEvent('download')
  await click('Animated SVG')
  const data=await readFile(await (await download).path(),'utf8')
  await page.goto('data:image/svg+xml,'+encodeURIComponent(data))
  await expect(page.locator('[data-node-id="wheel"] animateTransform[type="rotate"]')).toHaveAttribute('dur','7s')
  await expect(page.locator('[data-node-id="p"] animate[attributeName="d"]')).toHaveAttribute('dur','4s')
  await expect(page.locator('animateTransform')).toHaveCount(1)
})

test('single ink keeps weave gaps and stacked cutouts when loaded as an image',async({page})=>{
  await page.goto('/')
  const lines=[-60,-20,20,60].map((y,i)=>({
    type:'line',id:'l'+i,name:'Line '+i,guide:false,start:{x:-100,y},end:{x:100,y},paint:{width:4}
  }))
  const cover={type:'circle',name:'Cover',guide:false,id:'c',center:{x:50,y:20},radius:14,
    count:8,hideBelow:true,motion:{Spin:{seconds:4,phase:0,low:0,high:100,smoothing:100}}}
  const doc={id:'ink',name:'Ink',version:1,nodes:[...lines,
    {...lines[0],id:'v',start:{x:0,y:-90},end:{x:0,y:90}},cover],
    weaves:[{ids:['v','l1'],rule:'over',gap:6}]}
  const file='<svg><metadata id="mcg-v1">'+JSON.stringify(doc)+'</metadata></svg>'
  await page.locator('input[type=file]').setInputFiles({name:'ink.svg',mimeType:'image/svg+xml',buffer:Buffer.from(file)})
  await page.getByRole('button',{name:'Export',exact:true}).click()
  const download=page.waitForEvent('download')
  await page.getByRole('button',{name:'Animated SVG',exact:true}).click()
  const data=await readFile(await (await download).path(),'utf8')
  expect(data.match(/<mask /g)).toHaveLength(1)
  expect(data).toContain('<clipPath')
  const pixels=await page.evaluate(async svg=>{
    const img=new Image()
    img.src='data:image/svg+xml,'+encodeURIComponent(svg.replace(/viewBox="[^"]*"/,'viewBox="-120 -120 240 240" width="240" height="240"'))
    await img.decode()
    const context=document.createElement('canvas').getContext('2d')!
    context.canvas.height=240
    context.drawImage(img,0,0)
    return [[50,20],[75,20],[0,-20],[5,-20],[18,-20]].map(([x,y])=>context.getImageData(x+120,y+120,1,1).data[3])
  },data)
  expect(pixels).toEqual([0,255,255,0,255])
})
