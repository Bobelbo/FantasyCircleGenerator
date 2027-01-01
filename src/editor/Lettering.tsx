import { Section } from './Section'
import { useState } from 'react'
import type { CircleNode, Lettering } from '../contracts'
import { choices, fit, layout, symbols, traditions, unmatched } from '../lettering'
import { Field } from './App'

export function Letters({ node, update, lock }: { node: CircleNode, lock: () => void, update: (value: Lettering) => void }) {
  const [slot, choose] = useState(0)
  const [collection, browse] = useState(traditions[0])
  const text = node.text ?? { message: '', size: 24, mode: 'spread' }
  const band = node.kind === 'Band'
  const glyphs = text.glyphs ?? Array.from(text.message)
  const index = Math.min(slot, Math.max(0, glyphs.length - 1))
  const preview = layout(node)
  const missing = unmatched(text)
  function set(patch: Partial<Lettering>) {
    update({ ...text, ...patch })
  }
  function replace(value: string) {
    const next = [...glyphs]
    next[index] = value
    set({ message: text.message || value, glyphs: next, manual: [...new Set([...(text.manual ?? []), index])] })
  }
  return <Section title={<>{band ? 'Lettering' : 'Symbol'}</>}>
    <label className="field">{band ? 'Message' : 'Character'}<input type="text" value={text.message} onChange={e =>
      update(choices(text, band ? e.target.value : Array.from(e.target.value).at(-1) ?? ''))} /></label>
    <Field label="Size" min={.1} value={text.size} change={size => set({ size })} />
    {band && <>
      <label className="field">Mode<select value={text.mode} onChange={e => set({ mode: e.target.value as Lettering['mode'] })}>
        <option value="spread">Spread</option><option value="compact">Compact</option><option value="fixed">Fixed</option>
      </select></label>
      <label className="field">Align<select value={text.align ?? 'start'} onChange={e => set({ align: e.target.value as Lettering['align'] })}>
        <option value="start">Start</option><option value="middle">Middle</option><option value="end">End</option>
      </select></label>
      <Field label="Arc (°)" min={.01} value={text.span ?? 360} change={span => set({ span: Math.min(360, span) })} />
      <Field label="Spacing" min={0} value={text.spacing ?? 0} change={spacing => set({ spacing })} />
      <label className="row">Lock spacing<input type="checkbox" checked={!!node.lockSpacing} onChange={lock} /></label>
      <label className="row">Flip glyphs<input type="checkbox" checked={!!text.flip} onChange={() => set({ flip: !text.flip })} /></label>
      <p>{preview.glyphs.length} characters{preview.overlap && ' · Check overlap'}</p>
      <button onClick={() => set({ size: fit(node) })}>Fit to arc</button>
    </>}
    <details><summary>Traditions</summary>
      {traditions.map(name => {
        const pool = text.traditions ?? traditions
        const selected = pool.includes(name)
        return <label key={name} className="row">{name}<input type="checkbox" checked={selected} onChange={() =>
          update(choices({ ...text, traditions: selected ? pool.filter(t => t !== name) : [...pool, name] }, text.message))} /></label>
      })}
      <p>Norse, Old English and Celtic match letters. Other collections supply decorative symbols.</p>
    </details>
    {!!missing.length && <p>Unmatched letters · {missing.join(' ')}</p>}
    <button onClick={() => update(choices(text, text.message, true))}>Shuffle</button>
    {band && <div className="choices glyphs">{glyphs.map((g, i) =>
      <button key={i} aria-label={'Glyph ' + (i + 1)} aria-pressed={index === i} onClick={() => choose(i)}>{g}</button>)}</div>}
    <label className="field">Replace {index + 1}<input type="text" value={glyphs[index] ?? ''} onFocus={e => e.target.select()}
      onChange={e => { const c = Array.from(e.target.value).at(-1); if (c) replace(c) }} /></label>
    <label className="field">Collection<select value={collection} onChange={e => browse(e.target.value)}>
      {traditions.map(t => <option key={t}>{t}</option>)}</select></label>
    <div className="choices glyphs">{[...new Set(symbols(collection))].map(value =>
      <button key={value} onClick={() => replace(value)}>{value}</button>)}</div>
  </Section>
}
