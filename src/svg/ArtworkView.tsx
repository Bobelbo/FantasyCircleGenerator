import { activeEffects } from '../core/motion'
import { PlaybackCanvas } from './Playback'
import { extent, square } from './bounds'
export { extent, square } from './bounds'
import { memo, useLayoutEffect, useRef } from 'react'
import type { Artwork } from '../contracts'
import { scene } from '../core'
import { Layers } from './Layers'

export const Preview = memo(function Preview({doc,animate=false}: {doc:Artwork,animate?:boolean}) {
  const ref=useRef<SVGSVGElement>(null)
  const moving=animate && activeEffects(doc).length>0
  useLayoutEffect(()=>{
    const svg=ref.current
    if (svg) svg.setAttribute('viewBox',square(extent(svg)))
  },[doc,moving])
  if (moving) return <PlaybackCanvas doc={doc} playing thumbnail view={{x:0,y:0,zoom:1,showGuides:false}}/>
  return <svg ref={ref} aria-hidden="true">
    <Layers doc={doc} shapes={scene(doc,false)} selection={[]} zoom={1} interactive={false} clean/>
  </svg>
})
