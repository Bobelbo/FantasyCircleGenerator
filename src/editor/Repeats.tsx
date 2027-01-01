import { Section } from './Section'
import type { Artwork, Repeat, Shape } from '../contracts'
import { canAttach, evaluate, repeatPoints } from '../core'
import { Field } from './App'
import { targetLabel } from './targetLabel'

export function Repeats({ node, doc, update }: { node: Shape, doc: Artwork, update: (value?: Repeat) => void }) {
  if (node.type !== 'circle' || node.kind !== 'Group') return null
  const repeat = node.repeat
  function set(patch: Partial<Repeat>) {
    update({ count: 6, mode: 'around', ...repeat, ...patch })
  }
  const eligible = (n: Shape) => n.id !== node.id && canAttach(doc, node.id, { hostId: n.id, index: 0 })
  const hosts = repeat?.mode === 'points' ? doc.nodes.filter(eligible) : []
  const host = repeat?.mode === 'points' && evaluate(doc).find(n => n.id === repeat.hostId)
  const points = host && repeat ? repeatPoints(host, { ...repeat, every: 1, first: 1, custom: undefined }) : []
  const selected = host && repeat ? repeatPoints(host, repeat) : []
  const used = new Set(selected.map(p => p.anchor.index % 1000))
  const indices = repeat?.custom ?? selected.map(p => p.anchor.index % 1000)
  return <Section title="Repeat">
    <label className="field">Mode<select value={repeat?.mode ?? ''} onChange={e => {
      const mode = e.target.value as Repeat['mode']
      if (!mode) update()
      else set({ mode, hostId: mode === 'points' ? doc.nodes.find(eligible)?.id : undefined, custom: undefined, fixed: undefined })
    }}>
      <option value="">Off</option><option value="around">Around center</option>
      <option value="points">On points</option><option value="mirror">Mirror</option>
    </select></label>
    {repeat && <>
      {repeat.mode === 'points' ? <>
        <label className="field">Host<select value={repeat.hostId ?? ''} onChange={e => set({ hostId: e.target.value, custom: undefined, fixed: undefined })}>
          <option value="" disabled>Choose host</option>
          {hosts.map(n => <option key={n.id} value={n.id}>{targetLabel(doc, { hostId: n.id, index: 0 }).split(' · ')[0]}</option>)}
        </select></label>
        {repeat.fixed ? <p>{repeat.fixed.length} detached placements. Choose a host to reconnect.</p> : <>
        <label className="field">Set<select value={repeat.points ?? 'tips'}
          onChange={e => set({ points: e.target.value as Repeat['points'], custom: undefined })}>
          <option value="tips">Tips</option><option value="midpoints">Midpoints</option>
          <option value="inner">Inner corners</option><option value="intersections">Intersections</option>
        </select></label>
        <Field label="Every" min={1} max={360} value={repeat.every ?? 1} change={every => set({ every, custom: undefined })} />
        <Field label="Start at" min={1} max={360} value={repeat.first ?? 1} change={first => set({ first, custom: undefined })} />
        <p>{selected.length} placements</p>
        <div className="choices">{Array.from({ length: Math.max(points.length, ...indices) }, (_, i) => i + 1).map(i =>
          <button key={i} aria-label={'Placement ' + i} aria-pressed={indices.includes(i)}
            onClick={() => set({ custom: indices.includes(i) ? indices.filter(v => v !== i) : [...indices, i] })}>{i}</button>)}</div>
        {indices.filter(i => i > points.length).map(i => <p key={i}>{i} · {!indices.includes(points.length) && used.has(points.length) ? 'Using ' + points.length : 'Dormant'}</p>)}
        {repeat.custom && <button onClick={() => set({ custom: undefined })}>Use interval</button>}
        </>}
      </> : <>
        <Field label={repeat.mode === 'mirror' ? 'Axes' : 'Copies'} min={1} max={360} value={repeat.count} change={count => set({ count })} />
        {repeat.mode === 'around' && <Field label="Span (°)" value={repeat.span ?? 360} change={span => set({ span })} />}
      </>}
      <Field label="Start (°)" value={repeat.start ?? 0} change={start => set({ start })} />
      <Field label="Offset" value={repeat.offset ?? 0} change={offset => set({ offset })} />
      <Field label="Copy scale (%)" min={.01} value={(repeat.scale ?? 1) * 100} change={v => set({ scale: v / 100 })} />
      <Field label="Turn (°)" value={repeat.rotation ?? 0} change={rotation => set({ rotation })} />
    </>}
  </Section>
}
