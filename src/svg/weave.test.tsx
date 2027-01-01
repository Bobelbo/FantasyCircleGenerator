import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Artwork, Shape, Weave } from '../contracts'
import { scene } from '../core'
import { crossings, masks, type Stroke } from './weave'
import { Layers } from './Layers'

const rule: Weave = { rule: 'over', ids: ['a', 'b'], gap: 3 }
const a = { key: 'a', width: 4, paths: [[{ x: -8, y: 0 }, { x: 8, y: 0 }]] }
const b = { key: 'b', width: 2, paths: [[{ x: -4, y: 5 }, { x: 0, y: -5 }, { x: 4, y: 5 }]] }

it('uses authored order for alternate, flipped and directional crossings', () => {
  const below = (choice: Weave['rule']) => crossings(a, b, { ...rule, rule: choice }).map(hit => hit.key)
  expect(below('over')).toEqual(['b','b'])
  expect(below('under')).toEqual(['a','a'])
  expect(below('alternate')).toEqual(['b','a'])
  expect(below('flip')).toEqual(['a','b'])
  expect(below('left')).toEqual(['b','a'])
  expect(below('right')).toEqual(['a','b'])
  expect(crossings(a, b, rule)[0].cut.width).toBe(10)
})

it('ignores joins and cuts just the crossing portion of a self weave', () => {
  const ribbon: Stroke = { key: 'x', width: 1, paths: [[
    { x: -8, y: -8 }, { x: 8, y: 8 }, { x: -8, y: 8 }, { x: 8, y: -8 },
  ]] }
  expect(crossings(ribbon, ribbon, rule).map(h => h.cut)).toMatchObject([{ self: true, x: 0, y: 0 }])
  expect(crossings(a, { ...b, paths: [[{ x: 0, y: 0 }, { x: 0, y: 10 }]] }, rule)).toEqual([])
})

const line = (id: string, x: number, y: number, parentId?: string): Shape => ({
  id, name: id, guide: false, type: 'line', start: { x, y }, end: { x: -x, y: -y }, parentId,
})
const group: Shape = { id: 'g', name: 'G', guide: false, type: 'circle', kind: 'Group', radius: 1, count: 1, center: { x: 0, y: 0 } }
const doc: Artwork = {
  id: 'd', name: 'Test', version: 1,
  nodes: [group, line('a', 10, 0, 'g'), line('b', 0, 10, 'g'), line('c', 10, 10)],
  weaves: [rule, { ...rule, ids: ['g', 'c'] }],
}

it('preserves nested pair priorities through reordering and emits world-space masks', () => {
  for (const drawing of [doc, { ...doc, nodes: [...doc.nodes].reverse() }]) {
    const shapes = scene(drawing)
    const plans = masks(drawing, shapes)
    expect(shapes.map(s => [s.node.id, plans.get(s.key)?.cuts.length ?? 0]).sort())
      .toEqual([['a', 0], ['b', 1], ['c', 2], ['g', 0]])
    const svg = renderToStaticMarkup(<Layers doc={drawing} shapes={shapes} selection={[]} interactive={false} zoom={1} />)
    expect(svg.match(/<mask /g)).toHaveLength(2)
    expect(svg.match(/fill="black"/g)).toHaveLength(3)
  }
})

it('masks lower siblings except explicitly visible branches', () => {
  const cover: Shape = { ...group, id: 'cover', kind: undefined, radius: 20, hideBelow: true, showThrough: ['a'] }
  const drawing = { ...doc, nodes: [line('a', 1, 1), line('b', 3, 3), cover] }
  const plans = masks(drawing, scene(drawing))
  expect([...plans.keys()]).toEqual(['b'])
  expect(plans.get('b')?.interiors[0].node.id).toBe('cover')
})

it('draws a dense radial band and applies scale locks within a nested transform', () => {
  const spread: Shape = { ...group, scale: 2, repeat: { mode: 'around', count: 144 } }
  const locked = { ...line('beam', 0, 10, 'g'), lockWidth: true, paint: { width: 4 } }
  const band: Shape = {
    ...group, id: 'words', parentId: 'g', kind: 'Band', radius: 40, lockSpacing: true,
    text: { message: 'AB', mode: 'fixed', size: 10, spacing: 4 },
  }
  const drawing = { ...doc, weaves: [], nodes: [spread, locked, band] }
  const shapes = scene(drawing)
  const svg = renderToStaticMarkup(<Layers doc={drawing} shapes={shapes} selection={[]} interactive={false} zoom={1} />)
  expect(svg.match(/data-node-id="beam"/g)).toHaveLength(72)
  expect(svg.match(/data-node-id="words"/g)).toHaveLength(144)
  expect(svg).toContain('stroke-width="2"')
  expect(svg).toContain('rotate(17.188')
  expect(svg).not.toMatch(/NaN|Infinity/)
})
