import { useMemo, useRef, useState } from 'react'
import { Dice5, Shuffle, X } from 'lucide-react'
import type { Artwork } from '../contracts'
import { Preview } from '../svg/ArtworkView'
import { generate, movements, type Settings } from './generate'

const roll = () => crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase()

export function Randomize({doc,apply}:{doc:Artwork,apply:(art:Artwork)=>void}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open,setOpen] = useState(false)
  const [settings,set] = useState<Settings>(()=>({seed:roll(),stages:5,complexity:60,movement:'Moderate'}))
  const draft = useMemo(()=>open && settings.seed.trim() ? generate(settings) : null,[settings,open])
  const close = ()=>dialog.current?.close()
  return <>
    <button className="randomize" title="Randomize All" aria-label="Randomize All"
      onClick={()=>{setOpen(true);dialog.current?.showModal()}}><Dice5/><span>Randomize All</span></button>
    <dialog ref={dialog} className="generator" aria-labelledby="random-title" onClose={()=>setOpen(false)}>
      <h2 id="random-title">Randomize All<button aria-label="Close preview" onClick={close}><X/></button></h2>
      <div className="generator-body">
        <div className="generator-preview">{draft ? <Preview key={JSON.stringify(settings)} doc={draft} animate/> : 'Enter a seed to preview'}</div>
        <div className="generator-controls">
          {(['stages','complexity'] as const).map(key=><label key={key}>
            {key==='stages'?'Stages':'Complexity'}<strong>{settings[key]}{key==='complexity'?'%':''}</strong>
            <input type="range" aria-label={key==='stages'?'Stages':'Complexity'} min={key==='stages'?1:0}
              max={key==='stages'?12:100} value={settings[key]} onChange={e=>set({...settings,[key]:e.target.valueAsNumber})}/>
          </label>)}
          <label>Movement<strong>{settings.movement}</strong>
            <input type="range" aria-label="Movement" aria-valuetext={settings.movement}
              min={0} max={movements.length-1} step={1} value={movements.indexOf(settings.movement)}
              onChange={e=>set({...settings,movement:movements[e.target.valueAsNumber]})}/>
          </label>
          <label htmlFor="circle-seed">Seed</label>
          <div className="seed-row"><input id="circle-seed" maxLength={64} value={settings.seed}
            onChange={e=>set({...settings,seed:e.target.value})}/>
            <button onClick={()=>set({...settings,seed:roll()})}><Shuffle/>Reroll</button></div>
        </div>
      </div>
      <p>{doc.nodes.length ? <>Replacing <strong>{doc.name}</strong> removes all shapes and animations. You can undo this in one step.</>
        : <>Generate editable stages in <strong>{doc.name}</strong>. Reroll to try another design.</>}</p>
      <div className="row"><button onClick={close}>Cancel</button>
        <button className="replace" disabled={!draft} onClick={()=>{if(draft){apply(draft);close();set({...settings,seed:roll()})}}}>
          {doc.nodes.length?'Replace Circle':'Generate Circle'}</button></div>
    </dialog>
  </>
}
