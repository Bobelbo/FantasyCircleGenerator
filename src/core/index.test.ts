import { expect, test } from 'vitest'
import type { Artwork, CircleNode, LineNode, Shape } from '../contracts'
import { anchors, canAttach, evaluate, setCount } from './index'

const ring: CircleNode = {
  id: 'ring', name: 'Ring', type: 'circle', guide: true,
  center: { x: 10, y: 20 }, radius: 10, count: 4,
}
const line: LineNode = {
  id: 'line', name: 'Line', type: 'line', guide: false,
  start: { x: 2, y: 3, anchor: { hostId: 'ring', index: 4 } },
  end: { x: 10, y: 0 },
}
function artwork(...nodes: Shape[]): Artwork {
  return { version: 1, id: 'doc', name: 'Test', nodes }
}

test('circle points run clockwise from north after the center', () => {
  const points = anchors(artwork(ring))
  expect(points.map(point => point.anchor.index)).toEqual([0, 1, 2, 3, 4])
  const positions = [[10, 20], [10, 10], [20, 20], [10, 30], [0, 20]]
  positions.forEach(([x, y], i) => {
    expect(points[i].x).toBeCloseTo(x)
    expect(points[i].y).toBeCloseTo(y)
  })
})

test('hidden guides drive forward references in paint order through line midpoints', () => {
  const child = { ...ring, id: 'child', guide: false, center: {
    x: 1, y: 0, anchor: { hostId: 'line', index: 0 },
  } }
  const doc = artwork(child, line, ring)
  expect(evaluate(doc).map(node => node.id)).toEqual(['child', 'line', 'ring'])
  const visible = evaluate(doc, 0, false)
  expect(visible).toMatchObject([{ center: { x: 7, y: expect.closeTo(11.5) } }, { start: { x: 2, y: expect.closeTo(23) } }])
  expect(anchors(doc).filter(p => p.anchor.hostId === 'line')).toEqual([
    { x: 6, y: expect.closeTo(11.5), anchor: { hostId: 'line', index: 0 } },
    { x: 2, y: expect.closeTo(23), anchor: { hostId: 'line', index: 1 } },
    { x: 10, y: 0, anchor: { hostId: 'line', index: 2 } },
  ])
  const moved = artwork(child, line, { ...ring, radius: 20, center: { x: 20, y: 10 } })
  expect(evaluate(moved)[0]).toMatchObject({ center: { x: 7, y: expect.closeTo(6.5) } })
})

test('fallback uses the final rim point and restores the authored index after reopening', () => {
  const reduced = setCount(artwork(line, ring), ring.id, 2)
  expect(evaluate(reduced)[0]).toMatchObject({ start: { x: expect.closeTo(12), y: 33 } })
  expect(reduced.nodes[0]).toEqual(line)
  const restored = setCount(JSON.parse(JSON.stringify(reduced)), ring.id, 4)
  expect(evaluate(restored)[0]).toMatchObject({ start: { x: 2, y: expect.closeTo(23) } })
})

test.each([2, 3])('an occupied or contested fallback holds positions with peer %i', index => {
  const peer = { ...line, id: 'peer', start: { x: 0, y: 0, anchor: { hostId: ring.id, index } } }
  const reduced = setCount(artwork(line, ring, peer), ring.id, 2)
  expect(evaluate(reduced)[0]).toMatchObject({ start: { x: 2, y: expect.closeTo(23) } })
  const restored = setCount(reduced, ring.id, 4)
  expect(restored.nodes[0]).toEqual(line)
  expect(evaluate(artwork(...reduced.nodes.slice(0, 2)))[0]).toMatchObject({ start: { x: expect.closeTo(12), y: 33 } })
})

test('rejects self and transitive cycles even through hidden hosts', () => {
  const child = { ...ring, id: 'child', center: { x: 0, y: 0, anchor: { hostId: line.id, index: 2 } } }
  const doc = artwork(child, line, ring)
  const anchor = { hostId: child.id, index: 1 }
  expect(canAttach(doc, child.id, anchor)).toBe(false)
  expect(canAttach(doc, ring.id, anchor)).toBe(false)
  expect(canAttach(doc, 'new', anchor)).toBe(true)
  expect(canAttach(doc, 'new', { hostId: 'missing', index: 0 })).toBe(false)
  const cycle = artwork(child, line, { ...ring, center: { x: 0, y: 0, anchor } })
  expect(() => evaluate(cycle, 0, false)).toThrow(/cycle/)
})

const square: CircleNode = {
  ...ring, id: 'square', guide: false, polygon: true, rotation: 90,
}

test('a rotated square supplies clockwise vertices and closed edge midpoints', () => {
  const points = anchors(artwork(square))
  expect(points.map(point => point.anchor.index)).toEqual([0, 1, 2, 3, 4, 1001, 1002, 1003, 1004])
  const expected = [[10, 20], [20, 20], [10, 30], [0, 20], [10, 10],
    [15, 25], [5, 25], [5, 15], [15, 15]]
  expected.forEach(([x, y], i) => {
    expect(points[i].x).toBeCloseTo(x)
    expect(points[i].y).toBeCloseTo(y)
  })
  expect(() => setCount(artwork(square), square.id, 2)).toThrow(RangeError)
  expect(() => setCount(artwork(square), square.id, 361)).toThrow(RangeError)
})

test('a hexagon follows a hidden guide through reopening, detachment and restoration', () => {
  const hexagon = {
    ...square, count: 6, radius: 3, rotation: 17,
    center: { x: 0, y: 0, anchor: { hostId: ring.id, index: 0 } },
    radiusAnchor: { hostId: ring.id, index: 1 },
  }
  const restored = JSON.parse(JSON.stringify(artwork(hexagon, { ...ring, radius: 40 })))
  const [shape] = evaluate(restored, 0, false)
  if (shape.type !== 'circle') throw new Error('Expected a polygon')
  expect(shape.radius).toBeCloseTo(40)
  expect(shape.rotation).toBe(17)
  for (const vertex of shape.anchors.slice(1, 7)) {
    expect(Math.hypot(vertex.x - 10, vertex.y - 20)).toBeCloseTo(40)
  }
  const detached = { ...hexagon, radiusAnchor: undefined, radius: shape.radius }
  expect(evaluate(artwork(detached, ring))[0]).toMatchObject({ radius: 40 })
  expect(evaluate(artwork(hexagon, ring))[0]).toMatchObject({ radius: 10 })
  expect(canAttach(restored, hexagon.id, { hostId: hexagon.id, index: 1 })).toBe(false)
})

test('radius measures from the moving center to the target and drives downstream links', () => {
  const child = {
    ...ring, id: 'child', radiusAnchor: { hostId: square.id, index: 1001 },
    center: { x: 12, y: 21 },
  }
  const doc = artwork(child, square)
  expect(evaluate(doc)[0]).toMatchObject({ radius: 5 })
  expect(evaluate(artwork({ ...child, center: { x: 15, y: 19 } }, square))[0]).toMatchObject({ radius: 6 })
  const anchor = { hostId: child.id, index: 1 }
  expect(canAttach(doc, square.id, anchor)).toBe(false)
  expect(() => evaluate(artwork(child, { ...square, radiusAnchor: anchor }))).toThrow(/cycle/)
})

test('midpoint and vertex fallbacks stay independent and restore original radius links', () => {
  const child = { ...ring, id: 'child', radiusAnchor: { hostId: square.id, index: 1004 } }
  const peer = { ...line, start: { x: 0, y: 0, anchor: { hostId: square.id, index: 3 } } }
  const reduced = setCount(artwork(child, square, peer), square.id, 3)
  expect(evaluate(reduced)[0]).toMatchObject({ radius: expect.closeTo(5) })
  const occupied = { ...peer, end: { x: 0, y: 0, anchor: { hostId: square.id, index: 1003 } } }
  const blocked = setCount(artwork(child, square, occupied), square.id, 3)
  expect(evaluate(blocked)[0]).toMatchObject({ radius: expect.closeTo(Math.sqrt(50)) })
  const restored = setCount(JSON.parse(JSON.stringify(blocked)), square.id, 4)
  expect(restored.nodes[0]).toEqual(child)
})

test('clockwise rotation carries attachments through line endpoints and midpoints', () => {
  const host = { ...ring, rotation: 45 }
  const spoke = {
    ...line, rotation: 90, start: { x: 10, y: 20 },
    end: { x: 0, y: 0, anchor: { hostId: ring.id, index: 1 } },
  }
  const before = artwork(spoke, host)
  const points = anchors(before)
  const delta = 10 / Math.sqrt(2)
  expect(points[4]).toMatchObject({ x: expect.closeTo(10 + delta), y: expect.closeTo(20 - delta) })
  expect(points[2]).toMatchObject({ x: expect.closeTo(10 + delta), y: expect.closeTo(20 + delta) })
  expect(points[0]).toMatchObject({ x: expect.closeTo(10 + delta / 2), y: expect.closeTo(20 + delta / 2) })
  expect(spoke.end.anchor.index).toBe(1)
  const reopened = JSON.parse(JSON.stringify(before))
  reopened.nodes[0].rotation = 0
  reopened.nodes[1].rotation = 0
  reopened.nodes[1].name = spoke.name
  expect(evaluate(reopened)[0]).toMatchObject({ end: { x: 10, y: 10 } })
})

test('a freed midpoint fallback moves with its host before becoming dormant again', () => {
  const attached = { ...line,
    start: { x: 1, y: 2, anchor: { hostId: square.id, index: 1005 } },
    end: { x: 0, y: 0, anchor: { hostId: square.id, index: 1003 } },
  }
  const reduced = setCount(artwork({ ...square, count: 5 }, attached), square.id, 3)
  expect(evaluate(reduced)[1]).toMatchObject({ start: { x: expect.closeTo(17.54508), y: expect.closeTo(17.244717) } })
  const moved = artwork({ ...square, count: 3, center: { x: 80, y: 80 } }, {
    ...(reduced.nodes[1] as LineNode), end: { x: 0, y: 0 },
  })
  const expanded = setCount(moved, square.id, 4)
  const [host, follower] = evaluate(expanded)
  if (host.type !== 'circle' || follower.type !== 'line') throw new Error('Unexpected shapes')
  expect(follower.start.x).toBeCloseTo(host.anchors[8].x + 1)
  expect(follower.start.y).toBeCloseTo(host.anchors[8].y + 2)
  const occupied = artwork(...expanded.nodes, { ...ring, id: 'other', radiusAnchor: attached.end.anchor })
  expect(evaluate(setCount(occupied, square.id, 3))[1]).toMatchObject({ start: follower.start })
  expect(evaluate(setCount(occupied, square.id, 5))[1]).toMatchObject({ start: { x: expect.closeTo(87.54508), y: expect.closeTo(77.244717) } })
})

test('removing the last path knot leaves its follower dormant until undo', async () => {
  const { preserveOccurrences, makePath } = await import('./index')
  const start = {x:0,y:0}, end = {x:100,y:0}
  const path = makePath(start,end)
  path.knots.push({point:{x:29,y:31},in:start,out:start})
  const host:LineNode = {...line,id:'curve',start,end,path}
  const child:LineNode = {...line,start:{x:0,y:0,anchor:{hostId:'curve',index:3}}}
  const doc = artwork(host, child)
  const next = preserveOccurrences(doc,artwork({...host,path:{...path,knots:[]}},child))
  expect(evaluate(next)[1]).toMatchObject({start:{x:29,y:31}})
  expect(evaluate(preserveOccurrences(next,doc))[1]).toMatchObject({start:{x:29,y:31}})
})
