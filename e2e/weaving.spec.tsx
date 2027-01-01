import { test, expect } from '@playwright/test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Layers } from '../src/svg/Layers'
import { scene } from '../src/core'
import type { Artwork, LineNode } from '../src/contracts'

test('rasterized SVG gaps leave the upper stroke intact', async ({ page }) => {
  const line = (id: string,x: number,y: number): LineNode => ({id,name:id,guide:false,type:'line',start:{x,y},end:{x:100-x,y:100-y}})
  const doc: Artwork = {version:1,id:'test',name:'test',nodes:[line('a',0,50),line('b',50,0)],weaves:[{rule:'over',ids:['a','b'],gap:6}]}
  const svg = renderToStaticMarkup(<svg width="100" height="100" xmlns="http://www.w3.org/2000/svg">
    <Layers doc={doc} shapes={scene(doc)} selection={[]} zoom={1} interactive={false} /></svg>)
  const pixels = await page.evaluate(async markup => {
    const image = new Image()
    image.src = 'data:image/svg+xml,' + encodeURIComponent(markup)
    await image.decode()
    const context = document.createElement('canvas').getContext('2d')!
    context.drawImage(image, 0, 0)
    return [40, 45, 50, 55, 60].map(y => context.getImageData(50, y, 1, 1).data[3])
  }, svg)
  expect(pixels).toEqual([255, 0, 255, 0, 255])
})
