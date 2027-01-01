import { Section } from './Section'
import { produce } from 'immer'
import type { Artwork, Paint, Shape } from '../contracts'
import { resolvePaint } from '../appearance'
import { commit } from './session'
import { Field } from './App'

export function Appearance({ doc, node }: { doc: Artwork, node: Shape }) {
  const inherited = resolvePaint(doc, node)
  const style = node.styleId
  function set(patch: Partial<Shape>) {
    commit(produce(doc, d => { Object.assign(d.nodes.find(n => n.id === node.id)!, patch) }), node.id)
  }
  function create() {
    const name = prompt('Name the new style')?.trim()
    if (!name || name in (doc.styles ?? {})) return
    commit(produce(doc, d => {
      d.styles ??= {}
      d.styles[name] = inherited
      const n = d.nodes.find(n => n.id === node.id)!
      n.styleId = name
      delete n.paint
    }), node.id)
  }
  function controls(shared: boolean) {
    const paint = shared ? doc.styles![style!] : node.paint ?? {}
    const values = { ...inherited, ...paint }
    function change(key: keyof Paint, value?: string | number) {
      commit(produce(doc, d => {
        const current = d.nodes.find(n => n.id === node.id)!
        const target = shared ? d.styles![style!] : current.paint ??= {}
        if (value === undefined) delete target[key]
        else Object.assign(target, { [key]: value })
      }), node.id)
    }
    function reset(key: keyof Paint) {
      return <button title={'Reset ' + key} aria-label={'Reset ' + key}
        disabled={paint[key] === undefined} onClick={() => change(key)}>↺</button>
    }
    return <>
      {(['stroke', 'fill'] as const).map(key => <div className="paint" key={key}>
        <label className="row">{key === 'stroke' ? 'Stroke' : 'Fill'}
          <input type="color" value={values[key] === 'none' ? '#ffffff' : values[key]}
            onChange={e => change(key, e.target.value)} /></label>
        <button aria-pressed={values[key] === 'none'} onClick={() => change(key, values[key] === 'none' ? '#ffffff' : 'none')}>None</button>
        {reset(key)}
      </div>)}
      <div className="paint"><Field label="Width" min={0} value={values.width} change={v => change('width', v)} />{reset('width')}</div>
      <div className="paint"><Field label="Opacity (%)" min={0} max={100} value={values.opacity * 100} change={v => change('opacity', v / 100)} />{reset('opacity')}</div>
    </>
  }
  return <Section title="Appearance">
    <label className="field">Style<select value={style ?? ''} onChange={e => set({ styleId: e.target.value || undefined })}>
      <option value="">Inherit</option>{Object.keys(doc.styles ?? {}).map(s => <option key={s}>{s}</option>)}</select></label>
    {controls(false)}
    <label className="row">Lock width<input type="checkbox" checked={!!node.lockWidth} onChange={() => set({ lockWidth: !node.lockWidth })} /></label>
    <div className="row"><button onClick={() => set({ styleId: undefined, paint: undefined })}>Reset</button>
      <button onClick={create}>New style</button></div>
    {style && doc.styles?.[style] && <details><summary>Edit style · {style}</summary>{controls(true)}</details>}
    <div className="choices">{Object.entries(doc.styles ?? {}).map(([name, paint]) =>
      <button draggable key={name} onClick={() => set({ styleId: name })} title="Drag onto a layer"
        onDragStart={e => e.dataTransfer.setData('style', name)}><span style={{ color: paint.stroke }}>●</span>{name}</button>)}</div>
  </Section>
}
