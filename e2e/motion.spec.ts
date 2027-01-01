import {test,expect} from '@playwright/test'
import {readFile} from 'node:fs/promises'

test('preview, pause, export both SVG modes and reopen the editor',async({page},info)=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('/')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await button('New circle').click()
  await page.getByLabel('Circle name').fill('Night')
  await button('Create circle').click()
  await button('Petal').click()
  await page.getByLabel('Canvas',{exact:true}).click()
  for (const name of ['Spin','Orbit','Pulse','Flash']) await page.getByRole('checkbox',{name,exact:true}).check()
  await button('Play').click()
  const preview=page.getByLabel('Animation preview')
  await expect(preview.locator('path').first()).toBeVisible()
  await button('Pause').click()
  const paused=await preview.textContent()
  await page.waitForTimeout(80)
  expect(await preview.textContent()).toBe(paused)
  async function download(mode:string) {
    await button('Export').click()
    const file=page.waitForEvent('download',{timeout:10000})
    await button(mode).click()
    const data=await readFile(await (await file).path(),'utf8')
    expect(data).toContain('mcg-v1')
    expect(data).toContain('Spin')
    expect(data).not.toContain('transparent')
    return data
  }
  const resting=await download('Static SVG image')
  expect(resting).not.toContain('<animate')
  const animated=await download('Animated SVG')
  expect(animated).toContain('animateTransform')
  expect(animated).toContain('attributeName="opacity"')
  await button('Stop').click()
  await button('Library').click()
  await expect(page.locator('.tile [data-instance] path')).toHaveCount(1)
  await page.reload()
  await page.getByRole('button',{name:'Library',exact:true}).click()
  await button('Night').click()
  await expect(button('Play')).toBeEnabled()
  await button('Library').click()
  await page.locator('input[type=file]').setInputFiles({name:'Night.svg',mimeType:'image/svg+xml',buffer:Buffer.from(resting)})
  await expect(page.getByRole('tab')).toHaveCount(2)
  await expect(button('Play')).toBeEnabled()
  const svg=await page.context().newPage()
  await svg.goto('data:image/svg+xml,'+encodeURIComponent(animated))
  const result=await svg.evaluate(()=>{
    const root=document.documentElement as unknown as SVGSVGElement
    root.pauseAnimations()
    const group=document.querySelector<SVGGElement>('[data-instance]')!
    return [0,1,8].map(t=>{
      root.setCurrentTime(t)
      const m=group.getCTM()!
      return [m.a,m.b,Number(getComputedStyle(group.firstElementChild!).opacity)]
    })
  })
  expect(result[0][0]).toBeCloseTo(result[2][0],3)
  expect(result[1][1]).not.toBeCloseTo(result[0][1],3)
  expect(result[1][2]).toBeCloseTo(0)
  await page.evaluate(async data=>{
    const img=new Image(300,300)
    img.src='data:image/svg+xml,'+encodeURIComponent(data)
    document.body.replaceChildren(img)
    await img.decode()
  },animated)
  const before=await page.locator('img').screenshot()
  await page.waitForTimeout(270)
  const after=await page.locator('img').screenshot()
  expect(before.equals(after)).toBe(false)
  expect(errors).toEqual([])
})

test('SVG cubic follows two invisible moving guides between keyframes and at the seam',async({page})=>{
  await page.goto('/')
  const effect={seconds:4,phase:0,low:0,high:100,smoothing:100}
  const host={type:'circle',name:'East',id:'a',guide:true,center:{x:500,y:0},count:8,radius:10,motion:{Orbit:effect}}
  const end=(hostId:string)=>({x:0,y:0,anchor:{hostId,index:0}})
  const path={type:'line',id:'p',name:'Bridge',guide:false,start:end('a'),end:end('b'),path:{in:{x:-30,y:10},out:{x:20,y:40},knots:[]}}
  const doc={id:'demo',name:'Bridge',version:1,nodes:[host,{...host,id:'b',center:{x:-500,y:0},motion:{Orbit:{...effect,seconds:8,reverse:true}}},path]}
  const file='<svg xmlns="http://www.w3.org/2000/svg"><metadata id="mcg-v1">'+JSON.stringify(doc)+'</metadata></svg>'
  await page.locator('input[type=file]').setInputFiles({name:'bridge.svg',mimeType:'image/svg+xml',buffer:Buffer.from(file)})
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await button('Export').click()
  const download=page.waitForEvent('download')
  await button('Animated SVG').click()
  const data=await readFile(await (await download).path(),'utf8')
  expect(data).toContain('attributeName="d"')
  expect(data).not.toContain('<circle')
  await page.goto('data:image/svg+xml,'+encodeURIComponent(data))
  const samples=await page.evaluate(()=>{
    const svg=document.documentElement as unknown as SVGSVGElement
    svg.pauseAnimations()
    const path=document.querySelector('path')!
    return [0,.813,1.771,7.99,8].map(t=>{
      svg.setCurrentTime(t)
      const a=path.getPointAtLength(0),b=path.getPointAtLength(path.getTotalLength())
      return {t,x:a.x,y:a.y,u:b.x,v:b.y}
    })
  })
  for (const {t,x,y,u,v} of samples) {
    expect(Math.hypot(x-500*Math.cos(t*Math.PI/2),y-500*Math.sin(t*Math.PI/2))).toBeLessThan(.25)
    expect(Math.hypot(u+500*Math.cos(t*Math.PI/4),v-500*Math.sin(t*Math.PI/4))).toBeLessThan(.25)
  }
})

test('a repeated branch turns continuously without rewriting geometry or scrolling the page',async({page})=>{
  await page.setViewportSize({width:1100,height:620})
  await page.goto('/')
  const effect={seconds:4,phase:0,low:0,high:100,smoothing:100}
  const base={type:'circle',guide:false,radius:80,center:{x:0,y:0},count:8}
  const group={...base,id:'g',name:'Wheel',kind:'Group',repeat:{mode:'around',count:48},motion:{Spin:effect}}
  const child={...base,id:'p',name:'Petal',kind:'Petal',parentId:'g',center:{x:0,y:-100}}
  const doc={id:'test',name:'Wheel',version:1,nodes:[group,child]}
  const file='<svg><metadata id="mcg-v1">'+JSON.stringify(doc)+'</metadata></svg>'
  await page.locator('input[type=file]').setInputFiles({name:'wheel.svg',mimeType:'image/svg+xml',buffer:Buffer.from(file)})
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await page.locator('.tree').getByText(/Petal/).click()
  await page.locator('aside.right').hover()
  await page.mouse.wheel(0,3000)
  await expect.poll(()=>page.locator('aside.right').evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
  await page.locator('footer').hover()
  await page.mouse.wheel(0,3000)
  await page.evaluate(()=>window.scrollTo(0,10000))
  await expect.poll(()=>page.evaluate(()=>[scrollY,document.querySelector('footer')!.getBoundingClientRect().bottom])).toEqual([0,620])
  await button('Play').click()
  const svg=page.getByLabel('Animation preview').locator('svg').first()
  await expect(svg.locator('animateTransform').first()).toBeAttached()
  await button('Pause').click()
  const values=await svg.evaluate(node=>{
    const svg=node as unknown as SVGSVGElement
    const shape=svg.querySelector<SVGGElement>('[data-instance]')!
    return [0,.01,.02,.03,4].map(t=>{
      svg.setCurrentTime(t)
      const m=shape.getCTM()!
      return Math.atan2(m.b,m.a)*180/Math.PI
    })
  })
  for (const [i,value] of values.entries()) expect(value).toBeCloseTo(i===4?0:i*.9,3)
  await button('Export').click()
  const download=page.waitForEvent('download')
  await button('Animated SVG').click()
  const data=await readFile(await (await download).path(),'utf8')
  expect(data).toContain('type="rotate"')
  expect(data).toContain('calcMode="linear"')
  await button('Export').click()
  await page.getByLabel('Fixed frame rate').check()
  await page.getByLabel('Frame rate (Hz)').fill('240')
  const fixed=page.waitForEvent('download')
  await button('Animated SVG').click()
  const stepped=await readFile(await (await fixed).path(),'utf8')
  expect(stepped).toContain('calcMode="discrete"')
  expect(stepped.match(/keyTimes="([^"]+)"/)?.[1].split(';')).toHaveLength(961)
  await button('Library').click()
  const card=page.locator('.card .tile svg')
  await expect.poll(()=>card.evaluate(el=>(el as SVGSVGElement).getCurrentTime())).toBeGreaterThan(.05)
  await page.setViewportSize({width:440,height:350})
  await page.locator('.library').hover()
  await page.mouse.wheel(0,800)
  await expect.poll(()=>page.locator('.library').evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
})

test('an eight-second lettering spin turns a single layer in both previews',async({page})=>{
  await page.goto('/')
  const band={id:'band',name:'Letters',kind:'Band',type:'circle',guide:false,center:{x:0,y:0},radius:280,count:12,
    text:{size:24,mode:'spread',message:'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ'.repeat(6)},
    motion:{Spin:{seconds:8,phase:0,low:0,high:100,smoothing:100}}}
  const doc={version:1,id:'letters',name:'Letters',nodes:[band]}
  const file='<svg><metadata id="mcg-v1">'+JSON.stringify(doc)+'</metadata></svg>'
  await page.locator('input[type=file]').setInputFiles({name:'letters.svg',mimeType:'image/svg+xml',buffer:Buffer.from(file)})
  for (const name of ['Play','Library']) {
    await page.getByRole('button',{name,exact:true}).click()
    const layer=page.locator('.playback [data-speed="45"]')
    await expect(layer.locator('text')).toHaveCount(72)
    await expect(layer.locator('animateTransform')).toHaveCount(0)
    await expect.poll(()=>layer.evaluate(el=>el.getAnimations().length)).toBe(1)
    const timing=await layer.evaluate(el=>{
      const effect=el.getAnimations()[0].effect!
      return [effect.getTiming().duration,effect.getTiming().easing]
    })
    expect(timing).toEqual([8000,'linear'])
    const transform=await layer.evaluate(el=>getComputedStyle(el).transform)
    await expect.poll(()=>layer.evaluate(el=>getComputedStyle(el).transform)).not.toBe(transform)
  }
})

test('a linked spinning band stays inside static masks with a separate woven branch',async({page})=>{
  await page.goto('/')
  const base={type:'circle',guide:false,center:{x:0,y:0},radius:180,count:8}
  const host={...base,id:'host',name:'Circle'}
  const band={...base,id:'letters',kind:'Band',name:'Band',radius:160,
    center:{x:0,y:0,anchor:{hostId:'host',index:0}},
    motion:{Spin:{seconds:8,phase:0,low:0,high:100,smoothing:100}},
    text:{size:24,mode:'spread',message:'ᚠᚢᚦᚨᚱ'.repeat(6)}}
  const cover={...base,id:'cover',name:'Cover',kind:'Group',hideBelow:true}
  const star={...base,id:'star',name:'Star',kind:'Star',count:5,step:2,parentId:'cover'}
  const doc={id:'mask',version:1,name:'Masked band',nodes:[host,band,cover,star],
    weaves:[{ids:['star'],gap:4,rule:'left'}]}
  const file='<svg><metadata id="mcg-v1">'+JSON.stringify(doc)+'</metadata></svg>'
  await page.locator('input[type=file]').setInputFiles({name:'masked.svg',mimeType:'image/svg+xml',buffer:Buffer.from(file)})
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click()
  await click('Play')
  await expect(page.locator('.playback [mask] [data-node-id="letters"] animateTransform')).toHaveCount(1)
  await click('Export')
  const download=page.waitForEvent('download')
  await click('Animated SVG')
  const data=await readFile(await (await download).path(),'utf8')
  expect(data.match(/<animateTransform/g)).toHaveLength(1)
  expect(data).toContain('dur="8s"')
  await click('Stop')
  await page.locator('.tree').getByText('Band',{exact:true}).click()
  const rate=page.getByRole('group',{name:'Spin'}).getByLabel('Rotations / sec')
  await expect(rate).toHaveValue('0.125')
  await rate.fill('-0.25')
  await rate.blur()
  await click('Play')
  await click('Export')
  const reversed=page.waitForEvent('download')
  await click('Animated SVG')
  const reverseData=await readFile(await (await reversed).path(),'utf8')
  const svg=await page.context().newPage()
  await svg.goto('data:image/svg+xml,'+encodeURIComponent(reverseData))
  const turn=await svg.evaluate(()=>{
    const root=document.documentElement as unknown as SVGSVGElement
    root.pauseAnimations()
    root.setCurrentTime(1)
    return document.querySelector<SVGGElement>('[data-node-id="letters"] > g')!.transform.animVal.getItem(0).angle
  })
  expect(turn).toBeCloseTo(-90)
  await click('Library')
  await expect(page.locator('.thumbnail [mask] [data-node-id="letters"] animateTransform')).toHaveCount(1)
})

test('signed rates, target defaults, local recovery and editable SVG playback',async({page})=>{
  await page.goto('/')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  const group=(name:string)=>page.getByRole('group',{name,exact:true})
  await button('New circle').click()
  await page.getByLabel('Circle name').fill('Beacon')
  await button('Create circle').click()
  await button('Petal').click()
  await page.getByLabel('Canvas',{exact:true}).click()
  for (const name of ['Orbit','Pulse']) await group(name).getByRole('checkbox').check()
  const orbit=group('Orbit').getByLabel('Rotations / sec')
  await expect(orbit).toHaveValue('0.125')
  for (const value of ['0','-']) {
    await orbit.selectText()
    await orbit.press(value)
    await orbit.blur()
    await expect(orbit).toHaveValue('0.125')
  }
  await orbit.fill('-0.25')
  const pulse=group('Pulse')
  const rate=pulse.getByLabel('Cycles / sec')
  await rate.fill('-1')
  await rate.blur()
  await expect(rate).toHaveValue('0.5')
  await rate.fill('0.25')
  await pulse.getByLabel('Phase').fill('180')
  const target=pulse.getByLabel('Target')
  for (const [name,low,high] of [['rotation','-15','15'],['opacity','20','100'],['scale','80','120'],['offset','0','20']]) {
    await target.selectOption(name)
    await expect(pulse.getByLabel('Min')).toHaveValue(low)
    await expect(pulse.getByLabel('Max')).toHaveValue(high)
  }
  await button('Undo').click()
  await expect(target).toHaveValue('scale')
  await button('Redo').click()
  await pulse.getByLabel('Bearing').fill('90')
  await pulse.getByLabel('Min').fill('-10')
  await button('Play').click()
  await button('Pause').click()
  const instance=page.locator('.playback [data-instance]')
  const pose=await instance.evaluate(el=>(el as SVGGElement).transform.baseVal.getItem(0).matrix.e)
  expect(pose).toBeGreaterThan(18)
  await button('Stop').click()
  await button('Export').click()
  const file=page.waitForEvent('download')
  await button('Animated SVG').click()
  const data=await readFile(await (await file).path(),'utf8')
  const svg=await page.context().newPage()
  await svg.goto('data:image/svg+xml,'+encodeURIComponent(data))
  const samples=await svg.evaluate(()=>{
    const root=document.documentElement as unknown as SVGSVGElement
    root.pauseAnimations()
    const layer=document.querySelector<SVGGElement>('[data-instance]')!
    return [0,1,2,4].map(t=>{
      root.setCurrentTime(t)
      const m=Array.from(layer.transform.animVal).reduce((a,t)=>a.multiply(t.matrix),new DOMMatrix())
      return [m.e,m.f,m.b].map(n=>Math.round(n*1000)/1000 || 0)
    })
  })
  expect(samples).toEqual([[20,0,0],[0,-5,-1],[10,0,0],[20,0,0]])
  await button('Library').click()
  await page.reload()
  await page.getByRole('button',{name:'Library',exact:true}).click()
  await button('Beacon').click()
  for (const reopen of [false,true]) {
    if (reopen) {
      await button('Library').click()
      await page.locator('input[type=file]').setInputFiles({name:'Beacon.svg',mimeType:'image/svg+xml',buffer:Buffer.from(data)})
    }
    await page.locator('.tree').getByText(/Petal/).click()
    await expect(orbit).toHaveValue('-0.25')
    await expect(rate).toHaveValue('0.25')
    await expect(pulse.getByLabel('Phase')).toHaveValue('180')
    await expect(target).toHaveValue('offset')
    await expect(pulse.getByLabel('Bearing')).toHaveValue('90')
    await expect(pulse.getByLabel('Min')).toHaveValue('-10')
  }
})

test('pulsing repeats use 2x textures, pause together and survive editor and library transitions',async({page})=>{
  await page.goto('/')
  const base={type:'circle',guide:false,center:{x:0,y:0},radius:0,count:5}
  const group={...base,id:'repeat',kind:'Group',name:'Array',repeat:{mode:'around',count:5}}
  const moon={...base,id:'moon',parentId:'repeat',name:'Moon',center:{x:0,y:-120},radius:35,
    motion:{Pulse:{seconds:8,phase:90,low:68,high:110,smoothing:100,target:'scale'}}}
  const doc={version:1,id:'pulses',name:'Pulses',nodes:[group,moon]}
  const file='<svg><metadata id="mcg-v1">'+JSON.stringify(doc)+'</metadata></svg>'
  await page.locator('input[type=file]').setInputFiles({name:'pulse.svg',mimeType:'image/svg+xml',buffer:Buffer.from(file)})
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click()
  await click('Play')
  const circles=page.locator('.playback canvas')
  await expect(circles).toHaveCount(5)
  await click('Pause')
  const samples=()=>circles.evaluateAll(nodes=>nodes.map(el=>(el as HTMLCanvasElement).style.transform))
  const paused=await samples()
  expect(new Set(paused).size).toBe(1)
  await page.waitForTimeout(65)
  expect(await samples()).toEqual(paused)
  expect(await circles.first().evaluate(el=>el instanceof HTMLCanvasElement &&
    el.width===2*parseFloat(el.style.width)*devicePixelRatio)).toBe(true)
  await click('Play')
  await expect.poll(samples).not.toEqual(paused)
  await click('Stop')
  await expect(circles).toHaveCount(0)
  await click('Library')
  await expect(circles).toHaveCount(5)
})
