import type { CircleNode } from '../contracts'

// Measure ink in em units so zoom and group transforms never affect local anchors.
const cache = new Map<string, { x: number, y: number, height: number }>()
let context: CanvasRenderingContext2D | null | undefined
export function symbolMetrics(node: CircleNode) {
  const value = node.text?.glyphs?.[0] ?? Array.from(node.text?.message ?? '')[0] ?? '✧'
  const size = node.text?.size ?? 24
  let ink = cache.get(value)
  if (!ink && typeof document !== 'undefined') {
    context ??= document.createElement('canvas').getContext('2d')
    if (context) {
      context.font = '1024px serif'
      context.textAlign = 'center'
      const m = context.measureText(value)
      const height = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 1024
      if (height > 0) {
        ink = { height, x: (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2048,
          y: (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2048 }
        cache.set(value, ink)
      }
    }
  }
  return { x: (ink?.x ?? 0) * size, y: (ink?.y ?? 0) * size, height: ink?.height ?? 1 }
}
