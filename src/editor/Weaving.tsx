import { Section } from './Section'
import { produce } from 'immer'
import type { Artwork, Weave } from '../contracts'
import { Field } from './App'
import { commit } from './session'

export function Weaving({ doc, ids }: { doc: Artwork, ids: string[] }) {
  const selected = ids.map(id => doc.nodes.find(n => n.id === id)!)
  const first = selected[0]
  const siblings = doc.nodes.filter(n => n.parentId === first.parentId && n.id !== first.id)
  const sameParent = selected.every(n => n.parentId === first.parentId)
  const active = doc.weaves?.find(w => w.ids.length === ids.length && w.ids.every(id => ids.includes(id)))
  const members = active?.ids ?? ids
  const names = members.map(id => selected.find(n => n.id === id)?.name)
  function change(patch: Partial<Weave>) {
    const rule: Weave = { ids: members, rule: 'alternate', gap: 4, ...active, ...patch }
    commit(produce(doc, draft => {
      draft.weaves = (draft.weaves ?? []).filter(w => w.ids.length !== ids.length || !w.ids.every(id => ids.includes(id)))
      if (rule.rule !== 'joined') draft.weaves.push(rule)
    }), ids)
  }
  return <>
    {ids.length === 1 && <Section title="Mask">
      <label className="row">Hide lines beneath<input type="checkbox" checked={!!first.hideBelow}
        onChange={() => commit(produce(doc, d => {
          d.nodes.find(n => n.id === first.id)!.hideBelow = !first.hideBelow
        }), ids)} /></label>
      {first.hideBelow && <details><summary>Show through</summary>{siblings.map(n => {
        const exceptions = first.showThrough ?? []
        const checked = exceptions.includes(n.id)
        return <label className="row" key={n.id}>{n.name}<input type="checkbox" checked={checked}
          onChange={() => commit(produce(doc, d => {
            d.nodes.find(item => item.id === first.id)!.showThrough = checked ?
              exceptions.filter(id => id !== n.id) : [...exceptions, n.id]
          }), ids)} /></label>
      })}</details>}
    </Section>}
    <Section title="Crossings">
      {!sameParent ? <p>Select layers with the same parent to weave.</p> : <>
        <p>{ids.length === 1 ? 'Self crossings' : names.join(' · ')}</p>
        <label className="field">Rule<select value={active?.rule ?? 'joined'} onChange={e => change({ rule: e.target.value as Weave['rule'] })}>
          <option value="joined">Joined</option><option value="alternate">Alternate</option><option value="flip">Flip</option>
          <option value="left">Left under</option><option value="right">Right under</option>
          {ids.length > 1 && <>
            <option value="over">{names[0]} over</option><option value="under">{names[0]} under</option>
          </>}
        </select></label>
        {active && <Field label="Gap" min={0} value={active.gap} change={gap => change({ gap })} />}
        {ids.length === 1 && <p>Ctrl-click another layer to set a pair rule.</p>}
      </>}
      {doc.weaves?.filter(w => w !== active && w.ids.some(id => ids.includes(id))).map(w =>
        <p key={w.ids.join('/')}>{w.ids.map(id => doc.nodes.find(n => n.id === id)?.name).join(' · ')} — {w.rule}</p>)}
    </Section>
  </>
}
