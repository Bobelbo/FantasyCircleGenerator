import { useState } from 'react'
export { PlaybackCanvas } from '../svg/Playback'
import type { Artwork, Effect, Shape } from '../contracts'
import { activeEffects, effects, initial, synchronized } from '../core/motion'
import { Section } from './Section'
import { Field } from './App'
import { commit } from './session'

const targets = {
  scale: { label: 'Scale', unit: '%', low: 80, high: 120 },
  rotation: { label: 'Rotation', unit: '°', low: -15, high: 15 },
  offset: { label: 'Offset', unit: 'drawing units', low: 0, high: 20 },
  opacity: { label: 'Opacity', unit: '%', low: 20, high: 100 },
}

function RangeControls({ pulse, effect, change }: {
  pulse: boolean
  effect: Effect
  change: (patch: Partial<Effect>) => void
}) {
  const target = pulse ? effect.target ?? 'scale' : 'opacity'
  const { unit } = targets[target]
  return <>
    {pulse && <label className="field">Target
      <select value={target} onChange={event => {
        const target = event.currentTarget.value as keyof typeof targets
        const { low, high } = targets[target]
        change({ target, low, high })
      }}>
        {Object.entries(targets).map(([key, option]) =>
          <option key={key} value={key}>{option.label}</option>)}
      </select>
    </label>}
    {target === 'offset' && <Field precise label="Bearing (°)" value={effect.bearing ?? 0}
      change={bearing => change({ bearing })}/>}
    <Field precise label={`Min (${unit})`} value={effect.low} max={effect.high}
      min={target === 'opacity' ? 0 : undefined}
      change={low => {
        if (target !== 'scale' || low > 0) change({ low })
      }}/>
    <Field precise label={`Max (${unit})`} value={effect.high} min={effect.low}
      max={target === 'opacity' ? 100 : undefined} change={high => change({ high })}/>
    {!pulse && <Field precise label="Smoothing (%)" min={0} max={100}
      value={effect.smoothing} change={smoothing => change({ smoothing })}/>}
  </>
}

export function Motion({node,doc,update}: {node:Shape,doc:Artwork,update:(m:Shape['motion'])=>void}) {
  const [period,setPeriod] = useState(8)
  return <Section title="Animation">
    <p>Negative rates turn counterclockwise.</p>
    {effects.map(name => {
      const effect = node.motion?.[name]
      const rotation = name === 'Spin' || name === 'Orbit'
      const change = (patch: Partial<Effect>) => update({...node.motion, [name]: {...effect!, ...patch}})
      function setRate(rate: number) {
        if (rate === 0 || (!rotation && rate < 0)) return
        const seconds = 1 / Math.abs(rate)
        if (!Number.isFinite(seconds)) return
        change(rotation ? { seconds, reverse: rate < 0 } : { seconds })
      }
      return <div className="effect" role="group" aria-label={name} key={name}>
        <label className="row">{name}<input type="checkbox" checked={!!effect} onChange={() => {
          const motion = {...node.motion}
          if (effect) delete motion[name]
          else motion[name] = initial(name)
          update(motion)
        }}/></label>
        {effect && <>
          <Field precise label={rotation ? 'Rotations / sec' : 'Cycles / sec'} step={0.01}
            value={(rotation && effect.reverse ? -1 : 1) / effect.seconds} change={setRate}/>
          <Field precise label="Phase (°)" value={effect.phase} change={phase => change({ phase })}/>
          {!rotation && <RangeControls pulse={name === 'Pulse'} effect={effect} change={change}/>}
        </>}
      </div>
    })}
    {!!activeEffects(doc).length && <details><summary>Synchronize all layers</summary>
      <Field label="Loop (s)" min={.1} value={period} change={setPeriod}/>
      <p>Adjust each duration to fit whole cycles in this loop.</p>
      <button onClick={()=>commit(synchronized(doc,period),node.id)}>Apply to all layers</button>
    </details>}
  </Section>
}

export type Playback = 'play'|'pause'|'stop'
