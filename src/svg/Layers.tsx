import { rotatingBranches } from './Rotation'
import { symbolMetrics } from "../core/symbol"
import { memo, useId, useMemo } from 'react'
import { masks } from './weave'
import type { Artwork, Instance, Primitive } from '../contracts'
import { outline, transformPoint } from '../core'
import { layout } from '../lettering'
import { resolvePaint } from '../appearance'

export function shapeElement(n: Primitive, scale = 1) {
  if (n.type === 'line') {
    if (n.path) return <path d={outline(n)} />
    return <line x1={n.start.x} y1={n.start.y} x2={n.end.x} y2={n.end.y} />
  }
  if (n.kind === 'Symbol' || n.kind === 'Band') {
    const text = n.lockSpacing && n.text ? { ...n.text, spacing: (n.text.spacing ?? 0) / scale } : n.text
    const { glyphs, size } = layout({ ...n, text })
    const origin = n.kind === "Symbol" ? symbolMetrics(n) : undefined
    return <g textAnchor="middle" dominantBaseline={origin ? "alphabetic" : "central"} fontSize={size} fontFamily="serif">
      {glyphs.map(({ value, x, y, rotation }, i) =>
        <text key={i} x={origin?.x} y={origin?.y} transform={`translate(${x} ${y}) rotate(${rotation})`}>{value}</text>)}
    </g>
  }
  if (n.kind || n.bend || n.rounding || n.hiddenEdges?.length) return <path d={outline(n)} />
  if (n.polygon) return <polygon points={n.anchors.slice(1, n.count + 1).map(p => `${p.x},${p.y}`).join(' ')} />
  return <circle cx={n.center.x} cy={n.center.y} r={n.radius} />
}

interface Props {
  doc: Artwork
  shapes: Instance[]
  zoom: number
  selection: string[]
  maskShapes?: Instance[]
  bandSpins?: boolean
  rotate?: Set<string>
  clean?: boolean
  interactive: boolean
}

export const Layers = memo(function Layers({ doc, shapes, zoom, selection, interactive, clean, rotate, bandSpins, maskShapes }: Props) {
  const prefix = useId()
  function deduplicate(items:Instance[]) {
    // A mirrored line on the shared axis occupies exactly the same segment in both copies.
    const seen = new Set<string>()
    return items.filter(({ node, matrix }) => {
      if (node.type !== 'line' || node.path) return true
      const ends = [node.start, node.end].map(point => {
        const { x, y } = transformPoint(matrix, point)
        return Math.round(x * 1e6) + ',' + Math.round(y * 1e6)
      })
      const seam = node.id + ':' + ends.sort().join(':')
      if (seen.has(seam)) return false
      seen.add(seam)
      return true
    })
  }
  const maskSource = maskShapes ?? shapes
  const maskItems = useMemo(() => deduplicate(maskSource), [maskSource])
  const visible = maskSource===shapes ? maskItems : deduplicate(shapes)
  const plans = useMemo(() => masks(doc, maskItems), [doc, maskItems])
  const painted = visible.map(({node: n, matrix, key, opacity = 1}, index) => {
    if (n.type === 'circle' && n.kind === 'Group') return null
    const glyphs = n.type === 'circle' && (n.kind === 'Symbol' || n.kind === 'Band')
    const scale = Math.hypot(matrix[0], matrix[1]) || 1
    const shape = shapeElement(n, scale)
    const unit = 1 / (scale * zoom)
    const paint = resolvePaint(doc, n)
    const stroke = n.guide ? '#64d5c7' : paint.stroke
    const width = n.guide ? 2 * unit : paint.width / (n.lockWidth ? scale : 1)
    const solid = n.type === 'circle' && n.kind === 'Dot'
    const mask = plans.get(key)
    const id = prefix + '-' + index
    return <g key={key} mask={mask ? `url(#${id})` : undefined}>
      {mask && <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x="-1000000" y="-1000000" width="2000000" height="2000000">
          <rect x="-1000000" y="-1000000" width="2000000" height="2000000" fill="white" />
          {mask.cuts.map(({ x, y, angle, length, width: cutWidth, self }, i) =>
            <g key={i} transform={`translate(${x} ${y}) rotate(${angle})`}>
              <rect x={-length / 2} y={-cutWidth / 2} width={length} height={cutWidth} fill="black" />
              {self && <rect x={-length / 2} y={-width / 2 - .2} width={length} height={width + .4} fill="white" />}
            </g>)}
          {mask.interiors.map(({ node, matrix, key }) =>
            <g key={key} data-mask-instance={key} transform={`matrix(${matrix})`} fill="black" stroke="none">{shapeElement(node, Math.hypot(matrix[0], matrix[1]) || 1)}</g>)}
        </mask>
      </defs>}
      <g transform={`matrix(${matrix})`} data-node-id={n.id} data-instance={key}
      style={{ cursor: interactive && !n.pinned ? 'move' : undefined }}>
      <g stroke={stroke} fill={n.guide ? 'none' : (solid || glyphs) && paint.fill === 'none' ? stroke : paint.fill}
        opacity={n.guide ? 1 : paint.opacity * opacity} strokeWidth={glyphs ? width * .15 : width}
        strokeDasharray={n.guide ? `${6 * unit} ${4 * unit}` : undefined}>
        {bandSpins && n.type==='circle' && n.kind==='Band' && n.motion?.Spin &&
          <animateTransform attributeName="transform" type="rotate"
            from={`0 ${n.center.x} ${n.center.y}`}
            to={`${n.motion.Spin.reverse?-360:360} ${n.center.x} ${n.center.y}`}
            calcMode="linear" dur={n.motion.Spin.seconds+'s'} repeatCount="indefinite"/>}
        {shape}
      </g>
      {selection.includes(n.id) && <g stroke="#be9aff" strokeWidth={unit} fill="none" pointerEvents="none">{shape}</g>}
      {!clean && <g stroke="transparent" fill="none" strokeWidth={14 * unit}>{shape}</g>}
      </g>
    </g>
  })
  return <>{rotate ? rotatingBranches(visible,painted,rotate) : painted}</>
})
