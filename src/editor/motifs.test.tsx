import { expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { scene, outline } from '../core'
import { Layers } from '../svg/Layers'
import { motifs, construct } from './motifFixtures'

test.each(motifs)('%s constructs all named layers using editable sources', (name,count,parts) => {
  const doc = construct(name,count,parts)
  const shapes = scene(JSON.parse(JSON.stringify(doc)), false)
  expect(doc.nodes.filter(n => !n.parentId).map(n => n.name)).toEqual(('ring ring band ring ticks '+parts).split(' '))
  expect(shapes.length).toBeGreaterThan(doc.nodes.length)
  for (const { node, matrix } of shapes) {
    expect(matrix.every(Number.isFinite)).toBe(true)
    if (node.type === 'circle' && (node.kind === 'Band' || node.kind === 'Group')) continue
    expect(outline(node)).toMatch(/^M/)
  }
  const svg = renderToStaticMarkup(<Layers doc={doc} shapes={shapes} selection={[]} zoom={1} interactive={false}/>)
  expect(svg).not.toMatch(/NaN|Infinity|undefined/)
  expect(svg).toContain('<text')
})
