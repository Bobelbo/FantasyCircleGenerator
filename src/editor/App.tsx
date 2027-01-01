import { Tutorial } from './Tutorial'
import { Randomize } from './Randomize'
import { Motion, PlaybackCanvas, type Playback } from './Motion'
import { Export } from './Export'
import { Play, Pause, Square } from 'lucide-react'
import { activeEffects } from '../core/motion'
import { Section } from './Section'
import { useEffect, useState, type ReactNode } from 'react'
import { produce } from 'immer'
import {
  Copy, ClipboardPaste, Check, Circle, Hexagon, Plus, MousePointer2, Hand, Minus, Slash, Undo2, Redo2, Eye, EyeOff,
  X, Layers, Maximize, Trash2, Scan, PanelLeft, PanelRight, Magnet, Compass,
  Type, Asterisk, Folder, Spline, Flower, Leaf, Star, Dot, Disc, Rainbow, RotateCcw, Download, CircleDashed, Settings2,
} from 'lucide-react'
import type { Artwork, Endpoint, Shape } from '../contracts'
import { evaluate, scene, transformPoint, setCount, polar, project } from '../core'
import Canvas, { type Tool } from '../svg/Canvas'
import {
  useSession, activate, closeTab, navigate, start, retry, history, select, commit,
  freshView, changeView, checkpoint,
} from './session'
import Library from './Library'
import { targetLabel } from './targetLabel'
import { Repeats } from './Repeats'
import { Appearance } from './Appearance'
import { Letters } from './Lettering'
import { Weaving } from './Weaving'
import { Tree } from './Tree'
import { copySelection, pasteSelection, group, ungroup, deleteSelection, transformSelection } from './commands'
import { Curves } from './Curves'
import './style.css'

const tools = { Select: MousePointer2, Circle, Polygon: Hexagon, Line: Slash, Arc: Rainbow, Star, Spiral: Disc, Dot, Path: Spline, Petal: Flower, Leaf, Symbol: Asterisk, Band: Type, Pan: Hand }
const hints = {
  Symbol: 'Click to place a glyph',
  Band: 'Drag to size · Set the message in Properties',
  Path: 'Drag to draw · Shift-click to append a point',
  Petal: 'Drag from base to tip · Adjust each side independently',
  Leaf: 'Drag from base to tip',
  Arc: 'Drag to size · Set span in Properties',
  Star: 'Drag to a tip · Adjust the connection step for crossings',
  Spiral: 'Drag to set the outer radius',
  Dot: 'Click to place · Drag to size',
  Select: 'Click to select · Drag to move',
  Circle: 'Drag from the center to draw a circle',
  Polygon: 'Drag from the center to a vertex',
  Line: 'Drag between two points to draw a line',
  Pan: 'Drag to pan · Scroll to zoom',
}

export function Button({ name, children, onClick, pressed, disabled }: {
  name: string
  children: ReactNode
  onClick: () => void
  pressed?: boolean
  disabled?: boolean
}) {
  return <button type="button" aria-label={name} title={name} aria-pressed={pressed}
    disabled={disabled} onClick={onClick}>{children}</button>
}

export function Field({ label, value, change, min, max, precise, step }: {
  label: string
  value: number
  change: (n: number) => void
  min?: number
  max?: number
  precise?: boolean
  step?: number
}) {
  const formatted = precise ? String(value) : String(+value.toFixed(2))
  const [draft, edit] = useState<string>()
  return <label className="field">{label}
    <input type="number" value={draft ?? formatted} min={min} max={max} step={step ?? (precise || !max ? 'any' : 1)}
      onChange={e => {
        const input = e.currentTarget
        edit(input.value)
        // Keep incomplete input local, but apply valid edits before focus can move.
        // The rate step sets arrow increments. Typed fractions can be finer.
        const next = input.valueAsNumber
        if (!Number.isFinite(next) || next === value) return
        if (input.validity.rangeUnderflow || input.validity.rangeOverflow) return
        if (precise || input.validity.valid) change(next)
      }}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
      }}
      onBlur={() => edit(undefined)} />
  </label>
}

export function ShapeIcon({ node }: { node: Shape }) {
  if (node.type === 'circle' && node.kind === 'Group') return <Folder />
  if (node.type === 'line') return node.path ? <Spline /> : <Slash />
  if (node.kind && node.kind in tools) {
    const Icon = tools[node.kind as keyof typeof tools]
    return <Icon />
  }
  return node.polygon ? <Hexagon /> : <Circle />
}

function Multi({ selection }: { selection: string[] }) {
  const [angle, rotate] = useState(0)
  const [scale, resize] = useState(100)
  const [distance, move] = useState(0)
  const [bearing, turn] = useState(0)
  return <Section title={<>{selection.length} selected</>}>
    <Field label="Rotate (°)" value={angle} change={rotate} />
    <Field label="Scale (%)" value={scale} min={.01} change={resize} />
    <Field label="Move" value={distance} change={move} />
    <Field label="Bearing (°)" value={bearing} change={turn} />
    <button onClick={() => {
      transformSelection(angle, scale / 100, distance, bearing)
      rotate(0)
      resize(100)
      move(0)
    }}>Apply transform</button>
    <button onClick={deleteSelection}><Trash2 />Delete selection</button>
  </Section>
}

function Properties({ doc, node, onRename }: { doc: Artwork, node: Shape, onRename: (node: Shape, name: string) => void }) {
  const [shiftBearing, setShiftBearing] = useState(0)
  const shape = evaluate(doc).find(n => n.id === node.id)!
  function edit(change: (n: Shape) => void) {
    commit(produce(doc, draft => { change(draft.nodes.find(n => n.id === node.id)!) }), node.id)
  }

  function position(label: string, point: Endpoint, resolved: Endpoint) {
    if (node.pinned) return <Section title={<>{label}</>}>Fixed at center</Section>
    const origin = { x: 0, y: 0 }
    const { length, angle } = polar(origin, point)
    const bearing = point.bearing ?? angle
    function place(distance: number, degrees: number) {
      edit(n => {
        const next = { ...point, ...project(origin, degrees, distance), bearing: degrees }
        if (n.type === 'circle') n.center = next
        else n.start = next
      })
    }
    return <Section title={<>{label}</>}>
      {point.anchor && <div className="link"><Magnet /><span>{targetLabel(doc, point.anchor)}</span>
        <button onClick={() => edit(n => {
          if (n.type === 'circle') n.center = { ...resolved }
          else n.start = { ...resolved }
        })}>Detach</button>
      </div>}
      <Field label={point.anchor ? 'Offset' : 'Distance'} min={0} value={length} change={v => place(v, bearing)} />
      <Field label="Bearing (°)" value={bearing} change={v => place(length, v)} />
    </Section>
  }

  const transform = <Section title="Transform">
      {node.type === 'circle' && node.kind === 'Group' && (() => {
        const origin = { x: 0, y: 0 }
        const { angle, length } = polar(origin, node.shift ?? origin)
        const bearing = length ? angle : shiftBearing
        function shift(distance: number, bearing: number) {
          setShiftBearing(bearing)
          edit(n => { if (n.type === 'circle') n.shift = project(origin, bearing, distance) })
        }
        return <>
          <Field label="Translate" min={0} value={length} change={v => shift(v, bearing)} />
          <Field label="Move angle (°)" value={bearing} change={v => shift(length, v)} />
        </>
      })()}
      {node.type === 'circle' && <Field label="Rotation (°)" value={node.rotation ?? 0} change={v => edit(n => { n.rotation = v })} />}
      <Field label="Scale (%)" min={.01} value={(node.scale ?? 1) * 100} change={v => edit(n => { n.scale = v / 100 })} />
    </Section>

  function lineControls() {
    if (node.type !== 'line' || shape.type !== 'line') return null
    if (node.path) return <>{transform}<Curves {...{ doc, node, shape }} edit={fn => edit(n => {
      if (n.type === 'line') fn(n)
    })} /></>
    const { angle, length } = node.direction ?? polar(shape.start, shape.end)
    const link = node.end.anchor
    function setDirection(angle: number, length: number) {
      edit(n => {
        if (n.type !== 'line' || shape.type !== 'line') return
        n.direction = { angle, length }
        n.rotation = 0
        n.end = project(shape.start, angle, length)
      })
    }
    return <>
      {position('Start', node.start, shape.start)}
      {transform}
      <Section title="Line">
        {link && <>
          <div className="link"><Magnet /><span>{targetLabel(doc, link)}</span>
            <button onClick={() => setDirection(angle, length)}>Detach</button>
          </div>
          <p>Editing angle or length detaches the end point.</p>
        </>}
        <Field label="Angle (°)" value={angle} change={v => setDirection(v, length)} />
        <Field label="Length" value={length} min={0} change={v => setDirection(angle, v)} />
        <p>Clockwise from 12 o’clock.</p>
      </Section>
    </>
  }

  function radialControls() {
    if (node.type !== 'circle' || shape.type !== 'circle') return null
    const { kind, count, hiddenEdges = [] } = node
    function update(patch: Partial<import('../contracts').CircleNode>) {
      edit(n => { Object.assign(n, patch) })
    }
    return <>
      {kind === 'Arc' && <Field label="Span (°)" min={0.01} value={node.span ?? 120} change={span => update({ span: Math.min(360, span) })} />}
      {kind === 'Star' &&
        <Field label="Inner radius" min={0} value={node.inner ?? shape.radius * .46} change={inner => update({ inner })} />}
      {kind === 'Star' && <>
        <Field label="Step" min={1} max={Math.floor(count / 2)} value={node.step ?? 1} change={step => update({ step })} />
        <p>Step 1 uses inner corners. Higher steps connect every nth tip.</p>
      </>}
      {(kind === 'Petal' || kind === 'Leaf') && <>
        <Field label="Left width" value={node.left ?? shape.radius * (kind === 'Leaf' ? .25 : .4)} change={left => update({ left })} />
        <Field label="Right width" value={node.right ?? shape.radius * (kind === 'Leaf' ? .25 : .4)} change={right => update({ right })} />
      </>}
      {kind === 'Spiral' && <Field label="Turns" value={node.turns ?? 3} change={turns => update({ turns })} />}
      {node.polygon && <>
        <Field label="Bend" value={node.bend ?? 0} change={bend => update({ bend })} />
        <Field label="Rounding" min={0} value={node.rounding ?? 0} change={rounding => update({ rounding })} />
        <details><summary>Visible edges</summary><div className="choices">
          {Array.from({ length: count }, (_, i) => i + 1).map(edge =>
            <button key={edge} aria-label={'Edge ' + edge} aria-pressed={!hiddenEdges.includes(edge)}
              onClick={() => update({ hiddenEdges: hiddenEdges.includes(edge) ?
                hiddenEdges.filter(e => e !== edge) : [...hiddenEdges, edge] })}>{edge}</button>)}
        </div></details>
      </>}
    </>
  }

  function fixedRadius(value: number) {
    edit(n => {
      if (n.type === 'circle') {
        n.radius = value
        delete n.radiusAnchor
      }
    })
  }

  return <>
    <div className="row title"><ShapeIcon node={node} />
      <input key={node.name} aria-label="Name" defaultValue={node.name}
        onFocus={e => e.currentTarget.select()}
        onBlur={e => {
          const name = e.currentTarget.value.trim() || node.name
          e.currentTarget.value = name
          onRename(node, name)
        }}
        onKeyDown={e => {
          if (e.key === 'Escape') e.currentTarget.value = node.name
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
        }} />
      <Button name="Delete" onClick={deleteSelection}><Trash2 /></Button>
    </div>
    <label className="row component-guide"><CircleDashed />Guide<input type="checkbox" checked={node.guide}
      onChange={() => edit(n => { n.guide = !n.guide })} /></label>
    {node.type === 'circle' && shape.type === 'circle' &&
      <>{position(node.kind === 'Group' ? 'Pivot' : 'Center', node.center, shape.center)}
        {transform}
        {node.kind !== 'Group' && node.kind !== 'Symbol' && <Section title="Geometry">
          {node.radiusAnchor && <div className="link"><Magnet /><span>{targetLabel(doc, node.radiusAnchor)}</span>
            <button aria-label="Detach radius" onClick={() => fixedRadius(shape.radius)}>Detach</button>
          </div>}
          <Field label="Radius" value={shape.radius} min={1} change={fixedRadius} />
          {!['Leaf', 'Petal'].includes(node.kind ?? '') && <Field label={node.polygon ? 'Sides' : node.kind === 'Star' ? 'Tips' : 'Rim points'}
            value={node.count} min={node.polygon || node.kind === 'Star' ? 3 : 1} max={360}
            change={v => commit(setCount(doc, node.id, v), node.id)} />}
          {radialControls()}
        </Section>}
      </>}
    {node.type === 'line' && lineControls()}
    {node.type === 'circle' && shape.type === 'circle' && (node.kind === 'Symbol' || node.kind === 'Band') &&
      <Letters node={shape} lock={() => edit(n => { n.lockSpacing = !n.lockSpacing })} update={text => edit(n => { if (n.type === 'circle') n.text = text })} />}
    <Repeats {...{ doc, node }} update={repeat => edit(n => { if (n.type === 'circle') n.repeat = repeat })} />
    <Motion doc={doc} node={node} update={motion=>edit(n=>{ n.motion=motion })}/>
    <Appearance {...{ doc, node }} />

  </>
}

function backup(doc: Artwork) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(doc)], { type: 'application/json' }))
  link.download = doc.name + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export default function App() {
  const { page, ready, tabs, active, error, workspaceFailed, notice } = useSession()
  const browsing = page !== 'editor'
  const [tutorial,teach]=useState<string>()
  const [tool, choose] = useState<Tool>('Select')
  const [guides, guideMode] = useState(false)
  const [gridTabs, setGridTabs] = useState<Record<string, boolean>>({})
  const gridKey = tabs[active]?.key
  const grid = !!gridTabs[gridKey]
  const toggleGrid = () => setGridTabs(prev => ({ ...prev, [gridKey]: !prev[gridKey] }))
  const [spacing, setSpacing] = useState(50)
  const [divisions, setDivisions] = useState(12)
  const [layers, left] = useState(() => localStorage.getItem('mc.layers') !== 'closed')
  const [renaming, rename] = useState<string>()
  const [properties, right] = useState(() => localStorage.getItem('mc.properties') !== 'closed')
  useEffect(() => {
    localStorage.setItem('mc.layers', layers ? 'open' : 'closed')
    localStorage.setItem('mc.properties', properties ? 'open' : 'closed')
  }, [layers, properties])
  const current = tabs[active]
  useEffect(()=>{
    if (browsing || current?.key!==tutorial) teach(undefined)
  },[browsing,current?.key,tutorial])
  const [playback,play] = useState<Playback>('stop')
  useEffect(()=>{ play('stop') },[current?.key,browsing])
  const clipboard = useSession().hasClipboard
  useEffect(() => { start() }, [])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector('dialog[open], .circle-tour')) return
      if (!browsing && e.key === 'Escape' && e.target instanceof HTMLInputElement && e.target.type === 'number') choose('Select')
      if (e.key==='Escape' && playback!=='stop') { play('stop');return }
      if (browsing || !current || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      const { selected, view } = current
      const letter = e.key.toLowerCase()
      if (e.ctrlKey || e.metaKey) {
        if (!e.altKey && !e.shiftKey && (letter === 'c' || letter === 'v')) {
          e.preventDefault()
          if (letter === 'c') copySelection()
          else pasteSelection()
        }
        if (letter === 'g') {
          e.preventDefault()
          if (e.shiftKey) ungroup()
          else group()
        }
        if (letter === 'z' || letter === 'y') {
          e.preventDefault()
          history(e.shiftKey || letter === 'y')
        }
        return
      }
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) changeView({ showGuides: !view.showGuides })
      }
      if (e.key === 'Escape') {
        if (tool === 'Select') select()
        else choose('Select')
      }
      if (letter === 'g' && !e.repeat) toggleGrid()
      if (letter === 'v') choose('Select')
      if (letter === 'c') choose('Circle')
      if (letter === 'p') choose('Polygon')
      if (e.key === 'F2' && selected) {
        e.preventDefault()
        left(true)
        rename(selected)
      }
      if (letter === 'l') choose('Line')
      if (letter === 'h') choose('Pan')
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected) deleteSelection()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [current, browsing, clipboard, tool, playback])

  if (!ready) return <main>{error ? <button onClick={start}>{error} Retry</button> : 'Opening workspace…'}</main>
  const failed = tabs.findIndex(t => t.status === 'Save failed')
  const editor = () => {
    const { doc, view, selected, selection } = current
    const node = doc.nodes.find(n => n.id === selected)
    function finishRename(layer: Shape, value: string) {
      rename(undefined)
      const name = value.trim()
      if (!name || name === layer.name) return
      commit(produce(doc, draft => {
        draft.nodes.find(n => n.id === layer.id)!.name = name
      }), layer.id)
    }

    const fit = () => {
      const bounds = document.querySelector('.stage')!.getBoundingClientRect()
      const points = scene(doc, view.showGuides).flatMap(({ node: n, matrix }) => {
        if (n.type === 'line') return [n.start, ...(n.path?.knots.map(k => k.point) ?? []), n.end].map(p => transformPoint(matrix, p))
        if (n.kind === 'Group') return []
        const center = transformPoint(matrix, n.center)
        const r = Math.hypot(matrix[0], matrix[1]) * n.radius
        return [{ x: center.x - r, y: center.y - r }, { x: center.x + r, y: center.y + r }]
      })
      if (!points.length) return changeView({ ...freshView(), showGuides: view.showGuides })
      const xs = points.map(p => p.x)
      const ys = points.map(p => p.y)
      const minX = xs.reduce((a, v) => Math.min(a, v))
      const minY = ys.reduce((a, v) => Math.min(a, v))
      const w = xs.reduce((a, v) => Math.max(a, v)) - minX
      const h = ys.reduce((a, v) => Math.max(a, v)) - minY
      changeView({ x: minX + w / 2, y: minY + h / 2,
        zoom: Math.max(.1, Math.min(8, (bounds.width - 100) / (w || 1), (bounds.height - 190) / (h || 1))) })
    }

    return <>
      {tutorial===current.key && <Tutorial tool={tool} grid={grid} nodes={doc.nodes} finish={()=>{teach(undefined);choose('Select')}}/>}
      <div className="workspace">
        <aside className={layers ? '' : 'closed'}>
          <h2>{layers && <><Layers />Layers</>}
            <Button name="Toggle layers" onClick={() => left(!layers)}><PanelLeft /></Button>
          </h2>
          {layers && <>
            <Tree {...{ doc, selection, renaming, rename, finishRename }} />
            <Section title="View">
              <button aria-pressed={view.showGuides} onClick={() => changeView({ showGuides: !view.showGuides })}
                aria-label={view.showGuides ? 'Hide guides' : 'Show guides'}>
                {view.showGuides ? <Eye /> : <EyeOff />}Guides<kbd>Space</kbd></button>
              <button aria-pressed={grid} aria-label="Polar grid" onClick={toggleGrid}><Compass />Polar grid<kbd>G</kbd></button>
              {grid && <>
                <Field label="Ring spacing" min={5} max={1000} value={spacing} change={setSpacing} />
                <Field label="Divisions" min={3} max={180} value={divisions} change={setDivisions} />
              </>}
            </Section>
          </>}
        </aside>
        <div className="work">
          {playback!=='stop' ? <PlaybackCanvas key={current.key} doc={doc} view={view} playing={playback==='play'}/> : <>
          <Canvas key={current.key} {...{ doc, selected, selection, view, tool, guides, grid, spacing, divisions, select, commit, checkpoint, changeView }} />
          <div className="palette" role="toolbar" aria-label="Drawing tools">
            {Object.entries(tools).map(([name, Icon]) => <Button key={name} name={name}
              pressed={name === tool} onClick={() => choose(name as Tool)}><Icon /></Button>)}
            <i />
            <Button name="Guide mode" pressed={guides} onClick={() => guideMode(!guides)}>
              <CircleDashed />Guide mode
            </Button>
          </div>
          {!doc.nodes.length && tool === 'Select' && <div className="empty">
            <strong>Start drawing</strong>
            <p>Choose Circle, Polygon or Line, then drag from the center.</p>
          </div>}
          </>}
          <div className="zoom">
            <Button name="Zoom out" onClick={() => changeView({ zoom: Math.max(.1, view.zoom / 1.2) })}><Minus /></Button>
            <Button name="Reset view" onClick={() => changeView({ x: 0, y: 0, zoom: 1 })}>{Math.round(view.zoom * 100)}%</Button>
            <Button name="Zoom in" onClick={() => changeView({ zoom: Math.min(8, view.zoom * 1.2) })}><Plus /></Button>
            <i /><Button name="Fit to view" onClick={fit}><Maximize /></Button>
          </div>
        </div>
        <aside className={properties ? 'right' : 'right closed'}>
          <h2>{properties && <><Settings2 />Properties</>}
            <Button name="Toggle properties" onClick={() => right(!properties)}><PanelRight /></Button>
          </h2>
          {properties && (selection.length > 1 ? <Multi selection={selection} /> : node ? <Properties key={node.id} doc={doc} node={node} onRename={finishRename} /> :
            <>
              <Section title="Canvas"><div className="row"><Scan />Shapes<b>{doc.nodes.length}</b></div>
                <div className="row"><Compass />Guides<b>{doc.nodes.filter(n => n.guide).length}</b></div>
              </Section>
              <Section title="Shortcuts">
                {['Select V', 'Circle C', 'Polygon P', 'Line L', 'Pan H'].map(s => <div className="row" key={s}>{s.slice(0,-2)}<kbd>{s.at(-1)}</kbd></div>)}
              </Section>
            </>)}
          {properties && node && <Weaving doc={doc} ids={selection} />}
        </aside>
      </div>
      <footer><MousePointer2 />{tool}<i />{hints[tool]}{!['Select', 'Pan'].includes(tool) && ' · Esc to select'}<span /><Magnet />Snap to points</footer>
    </>
  }
  function browse(destination:'home'|'library') {
    navigate(destination)
    choose('Select')
  }
  return <main>
    <header>
      <button className="brand home-tab" aria-label="Magic Circle" title="Home" aria-current={page==='home' ? 'page' : undefined} onClick={()=>browse('home')}><svg viewBox="-20 -20 40 40" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.4">
        <circle r="16" />{[0, 60, 120].map(a => <ellipse key={a} rx="7" ry="18" transform={`rotate(${a})`} />)}
        <circle r="3" fill="currentColor" /></svg><span>Magic Circle</span></button>
      <button className="home-tab" aria-current={page==='library' ? 'page' : undefined} onClick={()=>browse('library')}>Library</button>
      <nav role="tablist">{tabs.map((t, i) => <div className="tab-wrap" key={t.key}><button role="tab"
        aria-selected={!browsing && active === i} onClick={() => { activate(i); choose('Select') }}>
        <CircleDashed />{t.doc.name}
        {t.status === 'Saved' && <Check />}<span>{t.status}</span>
      </button><Button name={'Close ' + t.doc.name} onClick={() => closeTab(t.key)}><X /></Button></div>)}</nav>

      {!browsing && current && <div className="undo">
        <Button name={playback==='play'?'Pause':'Play'} disabled={playback==='stop' && !activeEffects(current.doc).length}
          onClick={()=>play(playback==='play'?'pause':'play')}>{playback==='play'?<><Pause/>Pause</>:<><Play/>Play</>}</Button>
        {playback!=='stop' && <Button name="Stop" onClick={()=>play('stop')}><Square/>Stop</Button>}
        <Export doc={current.doc} selection={current.selection}/>
        <Randomize key={current.key} doc={current.doc} apply={draft=>{
          play("stop")
          choose("Select")
          rename(undefined)
          commit(draft)
          const bounds = document.querySelector(".work")?.getBoundingClientRect()
          if (bounds) changeView({x:0,y:0,zoom:Math.max(.1, Math.min(bounds.width-70,bounds.height-150)/620)})
        }}/>
        <i/>
        <Button name="Copy"  onClick={copySelection} disabled={!current.selected}><Copy /></Button>
        <Button name="Paste" onClick={pasteSelection} disabled={!clipboard}><ClipboardPaste /></Button>
        <Button name="Undo" onClick={() => history()} disabled={!current.past.length}><Undo2 /></Button>
        <Button name="Redo" onClick={() => history(true)} disabled={!current.future.length}><Redo2 /></Button>
      </div>}
    </header>
    {(failed >= 0 || workspaceFailed || notice) && <div className="notice">
      {failed >= 0 || workspaceFailed ? <>
        Save failed {current && <><button onClick={() => retry(failed >= 0 ? failed : active)}><RotateCcw />Retry</button>
        <button onClick={() => backup(tabs[failed >= 0 ? failed : active].doc)}><Download />Backup</button></>}
      </> : notice}
    </div>}
    {browsing || !current ? <Library landing={page==='home'} onTutorial={key=>{
      left(true);right(true);guideMode(false);choose('Select');teach(key)
    }}/> : editor()}
  </main>
}
