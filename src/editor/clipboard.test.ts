import { exportSelection } from './commands'
import { expect, test } from 'vitest'
import type { Artwork } from '../contracts'
import { evaluate } from '../core'
import { copyLayer, pasteLayer } from './clipboard'

const doc: Artwork = { version: 1, name: 'Test', id: 'doc', nodes: [
  { id: 'host', name: 'Host', type: 'circle', center: { x: 0, y: 0 }, radius: 60, count: 4, guide: true },
  { id: 'shape', name: 'Seal', type: 'circle', polygon: true, count: 6, guide: false,
    center: { x: 0, y: 0, anchor: { hostId: 'host', index: 0 } }, radius: 42,
    radiusAnchor: { hostId: 'host', index: 1 }, rotation: 30 },
] }

test('same-document duplicate maintains links but has a fresh identity', () => {
  const result = pasteLayer(doc, copyLayer(doc, 'shape'), 'shape')
  expect(result.id).not.toBe('shape')
  expect(result.doc.nodes[2]).toMatchObject({ radiusAnchor: { hostId: 'host' }, pinned: false })
  expect(evaluate(result.doc)[2]).toMatchObject({ radius: 60, rotation: 30 })
  expect(doc.nodes).toHaveLength(2)
})

test('paste without host preserves resolved size across documents', () => {
  const result = pasteLayer({ ...doc, id: 'other', nodes: [] }, copyLayer(doc, 'shape'))
  expect(result.doc.nodes[0]).not.toHaveProperty('radiusAnchor')
  expect(evaluate(result.doc)[0]).toMatchObject({ radius: 60, rotation: 30, pinned: true })
})

test('standalone export keeps the resolved linked radius without including external hosts',()=>{
  const selection=exportSelection(doc,['shape'])
  expect(selection.nodes).toHaveLength(1)
  expect(selection.nodes[0]).not.toHaveProperty('radiusAnchor')
  expect(evaluate(selection)[0]).toMatchObject({radius:60,center:{x:0,y:0},pinned:true})
  expect(doc.nodes[1]).toHaveProperty('radiusAnchor')
})
