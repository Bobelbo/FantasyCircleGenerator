export const strengths={None:0,Light:.5,Classic:1,Heavy:1.4}
export const presets={
  Smooth:{dither:'None',colors:0,soft:true},
  'Original GIF':{dither:'Classic',colors:0,soft:false},
  Retro:{dither:'Heavy',colors:8,soft:false},
  Engraved:{dither:'Light',colors:16,soft:false}
} as const
export type Raster={units:number,dither:keyof typeof strengths,colors:number,soft:boolean}

export function rasterSize(half:number,units:number) {
  if (!Number.isFinite(units) || units<=0) throw Error('Enter a positive pixel density.')
  return 2*(Math.ceil(half/units)+1)
}

// Keep the matrix phase fixed to world zero, including for non-multiples of four.
const bayer=[8,136,40,168,200,72,232,104,56,184,24,152,248,120,216,88]
export function thresholds(size:number,dither:Raster['dither']) {
  const half=size/2
  return bayer.map((_,i)=>{
    const value=bayer[((i-half)&3)+4*(((i>>2)-half)&3)]
    return Math.max(0,Math.min(254,127+(value-127)*strengths[dither]))
  })
}

// Fixed ramps keep new outer layers from changing the central palette.
export function reducedPalette(count:number) {
  const ramps=count===4 ? [[255,255,255]] :
    [[255,255,255],[187,138,255],[88,239,219],[255,173,87]]
  const levels=count/ramps.length
  return ramps.flatMap(rgb=>Array.from({length:levels},(_,i)=>
    rgb.map(c=>Math.round(c*(i+1)/levels))))
}
