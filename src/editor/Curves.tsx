import { Section } from './Section'
import { useState } from 'react'
import type { Artwork, Endpoint, LineNode, Point } from '../contracts'
import { polar, project } from '../core'
import { Field } from './App'
import { targetLabel } from './targetLabel'

export function Curves({ node, shape, doc, edit }: {
  node: LineNode, shape: LineNode, doc: Artwork, edit: (fn: (line: LineNode) => void) => void
}) {
  const [selected, choose] = useState(0)
  const curve = node.path!
  const points = [node.start, ...curve.knots.map(k => k.point), node.end]
  const index = Math.min(points.length - 1, selected)
  const knot = curve.knots[index - 1]
  const point = points[index]
  const origin = { x: 0, y: 0 }
  const { length, angle } = polar(origin, point)
  const bearing = point.bearing ?? angle
  function update(next: Endpoint) {
    edit(line => {
      if (index === 0) line.start = next
      else if (knot) line.path!.knots[index - 1].point = next
      else {
        delete line.direction
        line.end = next
      }
    })
  }
  function insert() {
    const at = Math.min(index, points.length - 2)
    const resolved = [shape.start, ...shape.path!.knots.map(k => k.point), shape.end]
    const a = resolved[at]
    const b = resolved[at + 1]
    const point = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    edit(line => line.path!.knots.splice(at, 0, {
      point, smooth: true,
      in: { x: (a.x - b.x) / 6, y: (a.y - b.y) / 6 },
      out: { x: (b.x - a.x) / 6, y: (b.y - a.y) / 6 },
    }))
    choose(at + 1)
  }
  function handle(side: 'in' | 'out', vector: Point) {
    const { angle, length } = polar(origin, vector)
    function set(angle: number, length: number) {
      edit(line => {
        const target = line.path!
        const next = project(origin, angle, length)
        if (!knot) target[side] = next
        else {
          const current = target.knots[index - 1]
          current[side] = next
          const opposite = side === 'in' ? 'out' : 'in'
          if (current.smooth) current[opposite] = project(origin, angle + 180, polar(origin, current[opposite]).length)
        }
      })
    }
    return <>
      <Field label={side === 'in' ? 'In length' : 'Out length'} min={0} value={length} change={v => set(angle, v)} />
      <Field label={side === 'in' ? 'In angle (°)' : 'Out angle (°)'} value={angle} change={v => set(v, length)} />
    </>
  }
  return <Section title={<>Path · {points.length} points</>}>
    <div className="choices">{points.map((_, i) =>
      <button key={i} aria-pressed={i === index} onClick={() => choose(i)}>{i + 1}</button>)}</div>
    <div className="row"><button onClick={insert}>Add point</button>
      {knot && <button onClick={() => edit(n => n.path!.knots.splice(index - 1, 1))}>Remove</button>}</div>
    {point.anchor && <div className="link"><span>{targetLabel(doc, point.anchor)}</span>
      <button onClick={() => update(knot ? shape.path!.knots[index - 1].point : index ? shape.end : shape.start)}>Detach</button></div>}
    {index === 0 && node.pinned ? <p>Fixed at center</p> : <>
      <Field label={point.anchor ? 'Offset' : 'Distance'} min={0} value={length}
        change={v => update({ ...point, ...project(origin, bearing, v) })} />
      <Field label="Bearing (°)" value={bearing}
        change={v => update({ ...point, ...project(origin, v, length), bearing: v })} />
    </>}
    {knot && <label className="row">Smooth join<input type="checkbox" checked={!!knot.smooth}
      onChange={() => edit(n => {
        const k = n.path!.knots[index - 1]
        k.smooth = !k.smooth
        if (k.smooth) k.in = project(origin, polar(origin, k.out).angle + 180, polar(origin, k.in).length)
      })} /></label>}
    {index > 0 && handle('in', knot?.in ?? curve.in)}
    {index < points.length - 1 && handle('out', knot?.out ?? curve.out)}
    <Field label="Extend start (px)" min={0} value={curve.extendStart ?? 0} change={v => edit(n => { n.path!.extendStart = v })} />
    <Field label="Extend end (px)" min={0} value={curve.extendEnd ?? 0} change={v => edit(n => { n.path!.extendEnd = v })} />
  </Section>
}
