import { instancesOf } from '../core/scene'
import { symbolMetrics } from "../core/symbol"
import { useRef, useState, useMemo, type PointerEvent } from 'react'
import { produce } from 'immer'
import type { Instance, Artwork, RadialKind, Endpoint, Point, Shape, SnapPoint, View } from '../contracts'
import { scene, repeatPoints, transformPoint, inversePoint, matrixFor, evaluate, instanceAnchors, canAttach, rotatePoint, polar, makeRadial, makePath } from '../core'
import { Layers } from './Layers'
import { transformed } from '../editor/commands'
import { targetLabel } from '../editor/targetLabel'

export type Tool = 'Select' | 'Circle' | 'Polygon' | 'Line' | 'Pan' | 'Path' | Exclude<RadialKind, 'Group'>

interface Props {
  doc: Artwork
  selected?: string
  selection?: string[]
  view: View
  tool: Tool
  guides: boolean
  grid: boolean
  spacing: number
  divisions: number
  select: (id?: string, additive?: boolean) => void
  commit: (doc: Artwork, id?: string | string[]) => void
  checkpoint: (doc: Artwork) => void
  changeView: (change: Partial<View>) => void
}

interface Drag {
  source?: Instance
  id: string
  action: string
  occurrence?: string
  origin: Point
  base: Artwork
  moved?: boolean
  pointer: number
  lastSave: number
  saved?: boolean
  draft?: Artwork
  blocked?: boolean
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function absolute({ x, y }: Point) {
  return { x, y }
}

function endpoint(p: Point, snap?: SnapPoint): Endpoint {
  return snap ? { x: 0, y: 0, anchor: snap.anchor } : absolute(p)
}

export default function Canvas(props: Props) {
  const { doc, view, selected, tool, guides, grid, spacing, divisions, select, changeView } = props
  const { zoom, x, y, showGuides } = view
  const creating = tool !== 'Pan' && tool !== 'Select'
  const drag = useRef<Drag | null>(null)
  const [preview, previewDoc] = useState<Artwork>()
  const [hover, setHover] = useState<Point>()
  const [target, setTarget] = useState<SnapPoint>()
  const [warning, warn] = useState('')
  const drawing = preview ?? doc
  const selection = useMemo(() => props.selection ?? (selected ? [selected] : []), [props.selection, selected])
  const resting = useMemo(() => scene(doc, showGuides), [doc, showGuides])
  // A new top-level shape paints last and cannot affect existing dependents.
  const overlay = preview && preview.nodes.length===doc.nodes.length+1 && !preview.nodes.at(-1)?.parentId
  const shapes = useMemo(() => {
    if (!preview) return resting
    if (!overlay) return scene(preview, showGuides)
    const last = preview.nodes.at(-1)!
    const linked = last.type==='circle' ? last.center.anchor || last.radiusAnchor : last.start.anchor || last.end.anchor
    if (!linked) return scene({...preview,nodes:[last]},showGuides)
    return instancesOf(evaluate(preview).slice(-1),showGuides)
  }, [preview, overlay, resting, showGuides])
  const [occurrence, chooseCopy] = useState<string>()
  const active = shapes.find(s => s.key === occurrence && s.node.id === selected) ?? shapes.find(s => s.node.id === selected)
  const current = active?.node
  const points = useMemo(() => instanceAnchors(resting), [resting])
  const nearby = useMemo(() => {
    if (points.length<=1500) return () => points
    const cells=new Map<string,SnapPoint[]>()
    const cell=(v:number)=>Math.floor(v*zoom/100)
    for (const p of points) {
      const key=cell(p.x)+','+cell(p.y)
      const list=cells.get(key) ?? []
      list.push(p)
      cells.set(key,list)
    }
    return (at:Point) => {
      const result:SnapPoint[]=[]
      const x=cell(at.x),y=cell(at.y)
      for (let i=x-1;i<=x+1;i++) for (let j=y-1;j<=y+1;j++) {
        const list=cells.get(i+','+j)
        if (list) for (const point of list) result.push(point)
      }
      return result
    }
  },[points,zoom])

  const repeat = current?.type === 'circle' && current.repeat?.mode === 'points' ? current.repeat : undefined
  const host = repeat && shapes.find(s => s.node.id === repeat.hostId)
  const placements = useMemo(() => {
    if (!host || !repeat || tool !== 'Select') return []
    const chosen = repeat.custom ?? repeatPoints(host.node, repeat).map(v => v.anchor.index % 1000)
    return repeatPoints(host.node, { ...repeat, every: 1, first: 1, custom: undefined }).map((point, i) => ({
      ...transformPoint(host.matrix, point), index: i + 1, chosen: chosen.includes(i + 1),
    }))
  }, [host, repeat, tool])

  const vicinity = points.length>1500 ? hover : undefined
  const dragging = !!preview
  const markers = useMemo(() => {
    const shown = []
    if (points.length>1500 && !vicinity) return []
    for (const point of vicinity ? nearby(vicinity) : points) {
      if (dragging && point.anchor.hostId===selected) continue
      if (!creating && !dragging && point.anchor.hostId !== selected) continue
      if (vicinity && distance(vicinity, point) * zoom > 100) continue
      shown.push(point)
      if (shown.length >= 1500) break
    }
    return shown
  }, [points, selected, creating, vicinity, dragging, zoom,nearby])

  const labels = hover ? markers.filter(p=>p.anchor.index>0 && distance(hover,p)*zoom<45) : []
  const dots=useMemo(()=> markers.length>180 ?
    <path pointerEvents="none" fill="#191820" stroke="#bea0f8" strokeWidth={1.4/zoom}
      d={markers.map(({x,y})=>`M${x-3/zoom} ${y}a${3/zoom} ${3/zoom} 0 1 0 ${6/zoom} 0a${3/zoom} ${3/zoom} 0 1 0 ${-6/zoom} 0`).join('')}/> :
    <g pointerEvents="none" fill="#191820" stroke="#bea0f8" strokeWidth={1.4/zoom}>
    {markers.map(({x,y,anchor})=><circle key={(anchor.occurrence ?? anchor.hostId)+'-'+anchor.index}
      cx={x} cy={y} data-anchor-index={anchor.index} r={3/zoom}/>)}
  </g>,[markers,zoom])

  function nearest(point: Point, exclude?: string, radiusCenter?: Point) {
    let best = 12 / zoom
    let snap: SnapPoint | undefined
    for (const candidate of nearby(point)) {
      if (candidate.anchor.hostId === exclude) continue
      if (radiusCenter && distance(candidate, radiusCenter) < 1) continue
      const d = distance(point, candidate)
      if (d < best) {
        snap = candidate
        best = d
      }
    }
    return snap
  }

  function world(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: x + (event.clientX - rect.left - rect.width / 2) / zoom,
      y: y + (event.clientY - rect.top - rect.height / 2) / zoom,
    }
  }

  function down(event: PointerEvent<SVGSVGElement>) {
    if (drag.current || event.button === 2) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const p = world(event)
    if ((event.ctrlKey || event.metaKey) && repeat && current) {
      const target = placements.find(point => distance(p, point) * zoom < 10)
      if (target) {
        const indices = repeat.custom ?? placements.filter(v => v.chosen).map(v => v.index)
        props.commit(produce(doc, draft => {
          const group = draft.nodes.find(n => n.id === current.id)
          if (group?.type === 'circle' && group.repeat) {
            group.repeat.custom = target.chosen ? indices.filter(i => i !== target.index) : [...indices, target.index]
          }
        }), current.id)
        return
      }
    }
    const hit = (event.target as Element).closest<SVGElement>('[data-node-id]')
    let id = hit?.dataset.nodeId ?? ''
    let action = hit?.dataset.handle ?? 'move'
    const key = hit?.dataset.instance
    let base = doc
    warn('')
    setTarget(undefined)
    if (tool === 'Pan' || event.button === 1) {
      action = 'pan'
    } else if (tool === 'Path' && event.shiftKey && current?.type === 'line' && current.path) {
      id = current.id
      action = 'end'
      const snap = nearest(p, id)
      if (snap && !canAttach(doc, id, snap.anchor)) {
        warn('Cannot attach • circular dependency')
        return
      }
      base = produce(doc, draft => {
        const line = draft.nodes.find(n => n.id === id)!
        if (line.type !== 'line' || !line.path) return
        const at = inversePoint(matrixFor(doc, id), snap ?? p)
        const out = makePath(current.end, at)!.out
        line.path.knots.push({ point: line.end, in: line.path.in, out })
        line.path.in = makePath(current.end, at)!.in
        line.end = endpoint(at, snap)
        delete line.direction
      })
      previewDoc(base)
    } else if (creating) {
      id = crypto.randomUUID()
      action = tool
      const pinned = !doc.nodes.length
      const snap = pinned ? undefined : nearest(p)
      const parentId = current?.type === 'circle' && current.kind === 'Group' ? current.id : current?.parentId
      const at = parentId ? inversePoint(matrixFor(doc, parentId), p) : p
      const center = pinned ? { x: 0, y: 0 } : !snap && Math.hypot(p.x, p.y) * zoom < 12
        ? parentId ? inversePoint(matrixFor(doc, parentId), { x: 0, y: 0 }) : { x: 0, y: 0 }
        : at
      const start = endpoint(center, snap)
      const name = tool + ' ' + (1 + doc.nodes.filter(n =>
        (n.type === 'line' ? n.path ? 'Path' : 'Line' : n.kind ?? (n.polygon ? 'Polygon' : 'Circle')) === tool).length)
      const node: Shape = tool === 'Line' || tool === 'Path'
        ? { id, name, pinned, guide: guides, type: 'line', path: tool === 'Path' ? makePath(center, { x: center.x + 100, y: center.y }) : undefined,
            direction: tool === 'Path' ? undefined : { angle: 90, length: 100 }, start, end: { x: center.x + 100, y: center.y } }
        : { id, name, pinned, guide: guides, type: 'circle', center: start, radius: 80,
            count: tool === 'Polygon' ? 6 : 12, polygon: tool === 'Polygon' ? true : undefined,
            ...tool === 'Circle' || tool === 'Polygon' ? {} : makeRadial(tool) }
      node.parentId = parentId
      base = { ...doc, nodes: [...doc.nodes, node] }
      previewDoc(base)
      select(id)
    } else {
      chooseCopy(key)
      if (id && (event.ctrlKey || event.metaKey || event.shiftKey)) {
        select(id, true)
        return
      }
      if (action === 'move' && selection.length > 1 && selection.includes(id)) action = 'multi'
      else select(id || undefined)
      if (!id) return
      const source = doc.nodes.find(n => n.id === id)
      if (source?.type === 'circle' && source.kind === 'Group' && action !== 'multi') action = 'group'
      if (source?.pinned && (action === 'move' || action === 'start')) return
    }
    drag.current = {
      origin: p, occurrence: creating && action !== 'end' ? undefined : key, action, id, base, pointer: event.pointerId, lastSave: Date.now(),
      draft: base === doc ? undefined : base,
    }
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const p = world(event)
    setHover(p)
    const d = drag.current
    if (!d) {
      setTarget(creating ? nearest(p) : undefined)
      return
    }
    if (event.pointerId !== d.pointer) return
    const { origin, id, action, base } = d
    if (action === 'pan') {
      changeView({ x: x + origin.x - p.x, y: y + origin.y - p.y })
      return
    }
    if (!d.moved && distance(p, origin) * zoom < 3) return
    d.moved = true
    if (action === 'multi' || action === 'group') {
      const delta = polar(origin, p)
      d.draft = transformed(base, action === 'group' ? [id] : selection, 0, 1, delta.length, delta.angle)
      previewDoc(d.draft)
      return
    }
    if (!d.source) {
      const instances = base===doc ? resting : scene(base)
      d.source = instances.find(s=>s.node.id===id && (!d.occurrence || s.key===d.occurrence))
        ?? {node:evaluate(base).find(n=>n.id===id)!,matrix:matrixFor(base,id),key:id}
    }
    const {node:resolved,matrix}=d.source
    const localPoint = inversePoint(matrix, p)
    const from = inversePoint(matrix, origin)
    const dx = localPoint.x - from.x
    const dy = localPoint.y - from.y
    const shift = (point: Point) => ({ x: point.x + dx, y: point.y + dy })
    const resize = action === 'radius' || (resolved.type === 'circle' && action === resolved.kind) || action === 'Circle' || action === 'Polygon'
    const position = action === 'move' && resolved.type === 'circle' ? shift(resolved.center) : localPoint
    const radiusCenter = resize && resolved.type === 'circle' ? resolved.center : undefined
    const snap = action.startsWith('vector') || action === 'move' && resolved.type === 'line' ? undefined : nearest(transformPoint(matrix, position), id, radiusCenter && transformPoint(matrix, radiusCenter))
    setTarget(snap)
    d.blocked = !!snap && !canAttach(base, id, snap.anchor)
    warn(d.blocked ? 'Cannot attach • circular dependency' : '')
    if (d.blocked) return

    const atSnap = snap ? inversePoint(matrix, snap) : localPoint
    d.draft = produce(base, draft => {
      const node = draft.nodes.find(n => n.id === id)!
      if (node.type === 'circle' && resolved.type === 'circle') {
        if (resize) {
          node.radius = Math.max(1, distance(atSnap, resolved.center))
          if (node.kind === 'Symbol' && node.text) {
            node.text.size = node.radius * 2 / symbolMetrics(node).height
            delete node.radiusAnchor
            return
          }
          if (action === 'Petal' || action === 'Leaf') {
            node.rotation = polar(resolved.center, atSnap).angle
          }
          if (snap) node.radiusAnchor = snap.anchor
          else delete node.radiusAnchor
        } else node.center = !snap && Math.hypot(position.x, position.y) * zoom < 12 ? { x: 0, y: 0 } : endpoint(position, snap)
      } else if (node.type === 'line' && resolved.type === 'line') {
        if (node.path && resolved.path && action.startsWith('vector')) {
          const [, index, side] = action.split(':')
          const i = Number(index)
          const at = resolved.path.knots[i]?.point ?? (i < 0 ? resolved.start : resolved.end)
          const vector = { x: localPoint.x - at.x, y: localPoint.y - at.y }
          const knot = node.path.knots[i]
          if (!knot) {
            if (i < 0) node.path.out = vector
            else node.path.in = vector
          } else {
            const other = side === 'in' ? 'out' : 'in'
            if (side === 'in') knot.in = vector
            else knot.out = vector
            if (knot.smooth) {
              const ratio = Math.hypot(knot[other].x, knot[other].y) / (Math.hypot(vector.x, vector.y) || 1)
              knot[other] = { x: -vector.x * ratio, y: -vector.y * ratio }
            }
          }
        } else if (node.path && action.startsWith('knot')) {
          node.path.knots[Number(action.slice(4))].point = endpoint(localPoint, snap)
        } else if (action === 'move') {
          for (const knot of node.path?.knots ?? []) knot.point = shift(knot.point)
          node.start = shift(node.start)
          node.end = shift(node.end)
        } else {
          const point = !snap && Math.hypot(p.x, p.y) * zoom < 12 ? inversePoint(matrix, { x: 0, y: 0 }) : endpoint(localPoint, snap)
          if (action === 'start') node.start = point
          else {
            if (action === 'Path') node.path = makePath(resolved.start, snap ? atSnap : point)
            if (snap || node.path) delete node.direction
            else {
              node.rotation = 0
              node.direction = polar(resolved.start, point)
            }
            // Rotation is applied after resolving the authored endpoint and its offsets.
            const local = rotatePoint(snap ? atSnap : point, resolved.start, -(node.rotation ?? 0))
            node.end = snap ? { anchor: snap.anchor, x: local.x - atSnap.x, y: local.y - atSnap.y } : local
          }
        }
      }
    })
    previewDoc(d.draft)
    if (Date.now() - d.lastSave >= 900) {
      props.checkpoint(d.draft)
      d.lastSave = Date.now()
      d.saved = true
    }
  }

  function end(event: PointerEvent<SVGSVGElement>) {
    const d = drag.current
    if (!d || event.pointerId !== d.pointer) return
    drag.current = null
    if (event.type === 'pointerup' && !d.blocked && d.draft) {
      props.commit(d.draft, d.action === 'multi' ? selection : d.id)
    } else if (d.saved) props.checkpoint(doc)
    previewDoc(undefined)
    setTarget(undefined)
  }

  function handle(p: Point, kind: string) {
    return <circle data-node-id={selected} data-instance={active?.key} data-handle={kind} cx={p.x} cy={p.y}
      r={5 / zoom} stroke="#1c1530" fill="#d6beff" strokeWidth={1.5 / zoom}
      style={{ cursor: kind === 'radius' ? 'ew-resize' : 'move' }} />
  }

  function control(at: Point, v: Point, i: number, side: 'in' | 'out') {
    const to = { x: at.x + v.x, y: at.y + v.y }
    return <g>
      <line x1={at.x} y1={at.y} x2={to.x} y2={to.y} stroke="#baa4e6" strokeWidth={1 / zoom} pointerEvents="none" />
      {handle(to, 'vector:' + i + ':' + side)}
    </g>
  }

  const extent = Math.hypot(x, y) + Math.hypot(window.innerWidth, window.innerHeight) / zoom
  const step = spacing * Math.max(1, Math.ceil(6 / (spacing * zoom)))
  const firstRing = Math.max(1, Math.floor((2 * Math.hypot(x, y) - extent) / step))
  return <div className="stage">
    <svg aria-label="Canvas" className={tool.toLowerCase()}
      onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      onDragOver={event => {
        if (event.dataTransfer.types.includes('style')) event.preventDefault()
      }}
      onDrop={event => {
        const id = (event.target as Element).closest<SVGElement>('[data-node-id]')?.dataset.nodeId
        const style = event.dataTransfer.getData('style')
        if (!id || !doc.styles?.[style]) return
        event.preventDefault()
        props.commit(produce(doc, draft => {
          draft.nodes.find(node => node.id === id)!.styleId = style
        }), id)
      }}
      onPointerLeave={() => { setHover(undefined); setTarget(undefined) }}
      onWheel={e => changeView({ zoom: Math.min(8, Math.max(.1, zoom * Math.exp(-e.deltaY / 650))) })}>
      <g style={{ transform: `translate(50%, 50%) scale(${zoom}) translate(${-x}px, ${-y}px)` }}>
        {grid && <g data-polar-grid="" stroke="#393644" fill="none" pointerEvents="none" strokeWidth={1 / zoom}>
          {Array.from({ length: Math.ceil(extent / step) - firstRing + 1 }, (_, i) =>
            <circle key={i} r={(firstRing + i) * step} />)}
          {Array.from({ length: divisions }, (_, i) =>
            <line key={i} y2={-extent} transform={`rotate(${360 * i / divisions})`} />)}
        </g>}
        <circle data-origin="" r={4 / zoom} fill="#c8aaff" pointerEvents="none" />
        <Layers doc={overlay ? doc : drawing} shapes={overlay ? resting : shapes} zoom={zoom} selection={selection} interactive={tool === 'Select'} />
        {placements.map(({ x, y, index, chosen }) =>
          <circle key={index} cx={x} cy={y} data-placement={index} r={5 / zoom}
            stroke="#74efce" fill={chosen ? '#74efce' : '#23202b'} strokeWidth={1.5 / zoom} pointerEvents="none" />)}
        {dots}
        {tool === 'Select' && current && <g transform={`matrix(${active.matrix})`}>{current.type === 'circle'
          ? <>{!current.pinned && handle(current.center, 'center')}
              {current.kind !== 'Group' && handle(current.polygon || current.kind ? current.anchors[1] ?? current.center : { x: current.center.x + current.radius, y: current.center.y }, 'radius')}</>
          : <>{!current.pinned && handle(current.start, 'start')}{handle(current.end, 'end')}
            {current.path && <>
              {control(current.start, current.path.out, -1, 'out')}
              {control(current.end, current.path.in, current.path.knots.length, 'in')}
              {current.path.knots.map((k,i) => <g key={i}>
                {control(k.point, k.in, i, 'in')}{control(k.point, k.out, i, 'out')}
                {handle(k.point, 'knot' + i)}
              </g>)}
            </>}</>}</g>}
      </g>
    </svg>
    <svg className="draft-overlay" aria-hidden="true">
      <g style={{ transform: `translate(50%, 50%) scale(${zoom}) translate(${-x}px, ${-y}px)` }}>
        {overlay && <Layers doc={drawing} shapes={shapes} zoom={zoom} selection={selection} interactive={false} />}
        {labels.map(({x,y,anchor}) =>
          <text key={(anchor.occurrence ?? anchor.hostId)+'-'+anchor.index} pointerEvents="none"
            x={x+8/zoom} y={y-8/zoom} fill="#dfceff" fontSize={12/zoom}>
            {['', 'M', 'I', 'X'][Math.floor(anchor.index / 1000)] + (anchor.index % 1000)}
          </text>)}
        {target && <g pointerEvents="none" fill={warning ? '#ff8888' : '#79efcf'}>
          <circle cx={target.x} cy={target.y} r={7 / zoom} />
          <text x={target.x + 12 / zoom} y={target.y + 18 / zoom} fontSize={12 / zoom}>
            {targetLabel(doc, target.anchor)}
          </text>
        </g>}
      </g>
    </svg>
    {'truncated' in shapes && shapes.truncated === true && !warning &&
      <div className="warning" role="status">Preview limit reached. Reduce the number of copies to see all shapes.</div>}
    {warning && <div className="warning" role="alert">{warning}</div>}
    <span className="coords">{hover ? 'R ' + Math.round(Math.hypot(hover.x, hover.y)) + '  ·  ' + (Math.round(Math.atan2(hover.x, -hover.y) * 180 / Math.PI) + 360) % 360 + '°' : ''}</span>
  </div>
}
