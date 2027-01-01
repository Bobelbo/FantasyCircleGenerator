import type { Artwork, Paint, Shape } from './contracts'

export function resolvePaint(doc: Artwork, node: Shape): Required<Paint> {
  const path: Shape[] = []
  let current: Shape | undefined = node
  while (current && !path.includes(current)) {
    path.unshift(current)
    const id: string | undefined = current.parentId
    current = id ? doc.nodes.find(n => n.id === id) : undefined
  }
  const result = { stroke: '#f6f3ff', width: 2, fill: 'none', opacity: 1 }
  for (const layer of path) {
    for (const paint of [layer.styleId && doc.styles?.[layer.styleId], layer.paint]) {
      if (!paint) continue
      if (paint.stroke !== undefined) result.stroke = paint.stroke
      if (paint.width !== undefined) result.width = paint.width
      if (paint.fill !== undefined) result.fill = paint.fill
      if (paint.opacity !== undefined) result.opacity = paint.opacity
    }
  }
  return result
}
