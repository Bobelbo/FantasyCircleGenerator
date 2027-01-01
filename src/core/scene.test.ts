import { expect, test } from 'vitest'
import type { Artwork, CircleNode, LineNode, Point, Shape } from '../contracts'
import {
  anchors, canAttach, evaluate, SCENE_LIMIT, preserveOccurrences, inversePoint, makePath, makeRadial, matrixFor,
  outline, pointPlacements, repeatPoints, scene, setCount, transformPoint,
} from './index'

const origin = { x: 0, y: 0 }
const star: CircleNode = {
  type: 'circle', kind: 'Star', id: 's', name: 'Star', count: 5, guide: false,
  radius: 10, center: origin,
}
const group: CircleNode = { ...star, id: 'g', kind: 'Group', count: 1, radius: 0 }
const line: LineNode = { id: 'l', name: 'Line', type: 'line', guide: false, start: origin, end: { x: 10, y: 0 } }
function art(...nodes: Shape[]): Artwork {
  return { id: 'd', name: 'Test', version: 1, nodes }
}
function close(actual: Point, x: number, y: number) {
  expect(actual.x).toBeCloseTo(x)
  expect(actual.y).toBeCloseTo(y)
}

test('signed polygon bend carries edge anchors, independent of edge visibility and rounding', () => {
  const source = { ...star, kind: undefined, polygon: true as const, count: 4, rotation: 45, bend: -4, rounding: 1 }
  const [primitive] = evaluate(art(source))
  const hidden = art({ ...source, hiddenEdges: [1, 3] })
  const midpoint = anchors(hidden).find(p => p.anchor.index === 1001)!
  close(midpoint, Math.sqrt(50) - 4, 0)
  expect(anchors(hidden)).toEqual(anchors(art(source)))
  expect(outline(primitive)).toMatch(/Q.*Z$/)
  expect(outline(evaluate(hidden)[0]).match(/M/g)).toHaveLength(2)
})

test('stepped stars expose all crossings and draw disjoint cycles', () => {
  const pentagram = art({ ...star, step: 2 })
  expect(anchors(pentagram).filter(p => p.anchor.index > 3000)).toHaveLength(5)
  const six = evaluate(setCount(pentagram, star.id, 6))[0]
  expect(outline(six).match(/Z/g)).toHaveLength(2)
  expect(anchors(art(star)).filter(p => p.anchor.index > 2000)).toHaveLength(5)
})

test('curve follows independent hosts through tangent extension and guide filtering', () => {
  const host = { ...star, guide: true }
  const path = makePath(origin, line.end)
  path.out = { x: 1, y: 0 }
  path.in = { x: -1, y: 0 }
  path.knots.push({
    point: { ...origin, anchor: { hostId: host.id, index: 1 } },
    in: { x: -2, y: 0 }, out: { x: 2, y: 1 },
  })
  const doc = art({ ...line, path: { ...path, extendStart: 5, extendEnd: 20 } }, host)
  const curve = evaluate(doc, 0, false)[0]
  expect(outline(curve)).toMatch(/^M-5 .*C.*C.*L30 /)
  close(anchors(doc)[3], 0, -10)
  expect(canAttach(doc, star.id, { hostId: line.id, index: 3 })).toBe(false)
})

test('nested group transforms preserve cross-parent anchors and hidden guides', () => {
  const host = { ...star, parentId: group.id, guide: true, scale: .5 }
  const pivot = { ...group, rotation: 90, shift: { x: 5, y: 7 }, scale: 3 }
  const follower = { ...line, start: { ...origin, anchor: { hostId: host.id, index: 1 } } }
  const doc = art(follower, pivot, host)
  expect(scene(doc, false).map(i => i.node.id)).toEqual(['l','g'])
  expect(evaluate(doc)[0]).toMatchObject({ start: { x: 20, y: expect.closeTo(7) } })
  const matrix = matrixFor(doc, host.id)
  close(inversePoint(matrix, { x: 20, y: 7 }), 0, -10)
  close(transformPoint(matrix, origin), 5, 7)
  expect(canAttach(doc, pivot.id, { hostId: host.id, index: 0 })).toBe(false)
  expect(scene(art({ ...pivot, hidden: true }, host))).toHaveLength(0)
})

test('numbered host placements restore after fallback and respect an occupied slot', () => {
  const eight = art({ ...star, count: 8 })
  const groupAtTips: CircleNode = { ...group, repeat: { mode: 'points', hostId: star.id, custom: [2, 8], count: 1 } }
  const doc = art(...eight.nodes, groupAtTips, { ...line, parentId: group.id })
  const occurrences = (d: Artwork) => scene(d).filter(i => i.node.id === line.id)
  close(transformPoint(occurrences(doc)[0].matrix, origin), Math.sqrt(50), -Math.sqrt(50))
  const reduced = setCount(doc, star.id, 6)
  close(transformPoint(occurrences(reduced)[1].matrix, origin), -Math.sqrt(75), -5)
  const restored = setCount(JSON.parse(JSON.stringify(reduced)), star.id, 8)
  expect(occurrences(restored)).toEqual(occurrences(doc))
  const host = evaluate(reduced)[0]
  const custom = (choices: number[]) => repeatPoints(host, { ...groupAtTips.repeat!, custom: choices })
  expect(custom([6,8])).toHaveLength(1)
  expect(custom([7,8])).toHaveLength(0)
  expect(repeatPoints(host, { mode: 'points', count: 1, every: 2 })).toHaveLength(3)
})

test('external snaps follow a named occurrence while siblings share the repeated frame', () => {
  const polar: CircleNode = { ...group, repeat: { mode: 'around', count: 4 } }
  const leaf = { ...star, kind: 'Leaf' as const, parentId: group.id }
  const doc = art(polar, leaf)
  const target = anchors(doc).find(p => p.anchor.occurrence === 'g:1/s' && p.anchor.index === 1)!
  close(target, 10, 0)
  const follower = { ...line, end: { ...origin, anchor: target.anchor } }
  const expanded = JSON.parse(JSON.stringify(art(polar, leaf, follower)))
  expect(evaluate(expanded)[2]).toMatchObject({ end: { x: 10, y: expect.closeTo(0) } })
  const branch = scene(art(polar, leaf, { ...follower, parentId: group.id }))
  expect(branch.filter(i => i.node.id === line.id)).toHaveLength(4)
  expect(branch.at(-1)?.node).toMatchObject({ end: { x: 0, y: -10 } })
})

test('dense nested mirrors share source geometry with distinct transforms and keys', () => {
  const around: CircleNode = { ...group, repeat: { mode: 'around', count: 48 } }
  const mirror: CircleNode = { ...group, id: 'm', parentId: group.id, repeat: { mode: 'mirror', count: 3 } }
  const children = Array.from({ length: 12 }, (_, i) => ({ ...star, id: 'tip' + i, parentId: mirror.id }))
  const shapes = scene(art(around, mirror, ...children)).filter(i => i.node.id.startsWith('tip'))
  expect(shapes).toHaveLength(3456)
  expect(new Set(shapes.map(s => s.key)).size).toBe(shapes.length)
  expect(new Set(shapes.map(s => s.node)).size).toBe(12)
  expect(shapes[12].matrix[0]).toBeCloseTo(-1)
})

test('all radial tools supply finite geometry and text tools supply glyph defaults', () => {
  const kinds = ['Arc','Star','Spiral','Dot','Petal','Leaf','Symbol','Band'] as const
  for (const kind of kinds) {
    const [shape] = evaluate(art({ ...star, ...makeRadial(kind) }))
    if (shape.type !== 'circle') throw Error('Unexpected shape')
    if (kind === 'Symbol' || kind === 'Band') expect(shape.text?.message).toBeTruthy()
    else expect(outline(shape)).toMatch(/^M/)
    expect(outline(shape)).not.toMatch(/NaN|Infinity|undefined/)
  }
})

test('point repeat identities track the authored host slot through changing filters and counts', () => {
  const source = { ...line, parentId: group.id }
  const repeat: CircleNode = { ...group, repeat: { mode: 'points', count: 1, custom: [2, 8], hostId: star.id } }
  const doc = art({ ...star, count: 8 }, repeat, source)
  const anchor = anchors(doc).find(p => p.anchor.occurrence === 'g:8/l' && p.anchor.index === 1)!.anchor
  const child = { ...star, id: 'child', center: { ...origin, anchor } }
  const modified = art(doc.nodes[0], { ...repeat, repeat: { ...repeat.repeat!, custom: [8] } }, source, child)
  const reduced = setCount(modified, star.id, 6)
  const slot = anchors(reduced).find(p => p.anchor.occurrence === 'g:8/l' && p.anchor.index === 1)!
  close(slot, -Math.sqrt(75), -5)
  expect(evaluate(reduced)[3]).toMatchObject({ center: { x: slot.x, y: slot.y } })
})

test('a host inside its own repeat yields no recursive copies', () => {
  const recursive: CircleNode = { ...group, repeat: { mode: 'points', count: 1, hostId: star.id } }
  const doc = art(recursive, { ...star, parentId: recursive.id })
  expect(scene(doc)).toEqual([])
  expect(canAttach(doc, group.id, { hostId: star.id, index: 0 })).toBe(false)
})

test('fixed point placements freeze the guide geometry with offset and rotation applied exactly once', () => {
  const repeated: CircleNode = { ...group, repeat: {
    mode: 'points', count: 1, custom: [2, 4], hostId: star.id, start: 7, rotation: 45, offset: 6, scale: .7,
  } }
  const source = { ...line, parentId: group.id }
  const doc = art({ ...star, guide: true, scale: 2 }, repeated, source)
  const [host, branch] = evaluate(doc)
  const fixed = pointPlacements(branch, host, matrixFor(doc, host.id), matrixFor(doc, ''))
  const detached = art({ ...repeated, repeat: { ...repeated.repeat!, fixed, hostId: undefined } }, source)
  const copies = (d: Artwork) => scene(d).filter(i => i.node.id === line.id)
  expect(copies(detached)).toEqual(copies(doc))
})

test('missing repeat copies borrow only a free final slot and restore after reloading', () => {
  const source = { ...star, parentId: group.id }
  const repeat = (count: number): CircleNode => ({ ...group, repeat: { mode: 'around', count } })
  const follower = (id: string, slot: number) => ({
    ...line, id, start: { ...origin, anchor: { occurrence: 'g:' + slot + '/s', hostId: star.id, index: 1 } },
  })
  const child = follower('a', 3)
  const occupied = follower('b', 1)
  const before = art(repeat(4), source, child, occupied)
  const reduced = preserveOccurrences(before, art(repeat(2), source, child, occupied))
  const position = (doc: Artwork) => evaluate(doc).find(node => node.id === 'a')
  expect(position(reduced)).toMatchObject({ start: { x: -10, y: expect.closeTo(0) } })
  const released = JSON.parse(JSON.stringify({ ...reduced, nodes: reduced.nodes.slice(0, 3) }))
  expect(position(released)).toMatchObject({ start: { x: expect.closeTo(0), y: 10 } })
  expect(position(preserveOccurrences(released, before))).toEqual(position(before))
  const competing = follower('c', 2)
  const contested = preserveOccurrences(art(repeat(4), source, child, competing), art(repeat(2), source, child, competing))
  expect(position(contested)).toMatchObject({ start: { x: -10, y: expect.closeTo(0) } })
})

test('nested repeat expansion stops at the reported scene limit without truncating exact fits', () => {
  const wrapper = (count: number): CircleNode => ({ ...group, repeat: { mode: 'around', count } })
  expect(scene(art(wrapper(SCENE_LIMIT))).truncated).toBeFalsy()
  const branch = { ...wrapper(360), id: 'inner', parentId: group.id }
  const copies = scene(art(wrapper(360), branch, { ...line, parentId: branch.id }))
  expect(copies).toHaveLength(SCENE_LIMIT)
  expect(copies.truncated).toBe(true)
})

test('symbol middle and bottom attachments follow glyph size and rotation', () => {
  const symbol: CircleNode = { ...star, ...makeRadial('Symbol'), center: { x: 10, y: 20 } }
  const attached = { ...line, start: { ...origin, anchor: { hostId: symbol.id, index: 0 } },
    end: { ...origin, anchor: { hostId: symbol.id, index: 2 } } }
  const check = (x: number, y: number) => {
    const [result] = evaluate(art(attached, symbol))
    if (result.type !== 'line') throw Error('Expected a line')
    close(result.start, 10, 20)
    close(result.end, x, y)
  }
  check(10, 38)
  symbol.rotation = 90
  symbol.text!.size = 60
  check(-20, 20)
})
