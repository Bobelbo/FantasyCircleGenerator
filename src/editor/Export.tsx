import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, X } from 'lucide-react'
import type { Artwork } from '../contracts'
import { activeEffects, playbackDoc, synchronized } from '../core/motion'
import { presets, strengths, type Raster } from '../svg/raster'
import { exportSelection } from './commands'

export function Export({doc,selection}:{doc:Artwork,selection:string[]}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const job=useRef<AbortController | null>(null)
  const [hz,rate]=useState(60)
  const [style,setStyle]=useState('Original GIF')
  const [options,configure]=useState<Raster>({units:2,...presets['Original GIF']})
  const [animate,setAnimate]=useState(false)
  const [size,setSize]=useState(0)
  const [warning,warn]=useState('')
  const canvas=useRef<HTMLCanvasElement>(null)
  const [gifError,setGifError]=useState(false)
  const [fixed,setFixed]=useState(false)
  const [partial,select]=useState(false)
  const [open,show]=useState(false)
  const [percent,progress]=useState<number>()
  const [error,report]=useState('')
  const drawing=useMemo(()=>partial && selection.length ?
    exportSelection(doc,selection) :
    doc,[doc,partial,selection])
  const active=activeEffects(drawing).length>0
  const busy=percent!==undefined
  const fps=fixed ? Math.min(50,hz) : 25
  const invalid=fixed && (hz<24 || hz>240 || !Number.isInteger(hz))
  const previewRate=active && animate && !invalid ? fps : 0
  useEffect(()=>{
    if (!open || busy) return
    const controller=new AbortController()
    const {signal}=controller
    setSize(0)
    warn('')
    const timer=setTimeout(async()=>{
      try {
        const {exportRaster}=await import('../svg/gif')
        if (signal.aborted || !canvas.current) return
        await exportRaster(drawing,options,signal,previewRate,undefined,canvas.current,setSize)
      } catch(e) {
        if (!signal.aborted) warn(e instanceof Error ? e.message : 'Preview unavailable.')
      }
    },100)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[open,busy,drawing,options,previewRate])
  async function save(format:'svg'|'animated'|'gif'|'png',sync=false) {
    const gif=format==='gif', png=format==='png'
    const animated=format==='animated'
    report('')
    setGifError(gif)
    progress(0)
    const controller=new AbortController()
    job.current=controller
    try {
      const source=sync?synchronized(drawing,8):drawing
      const blob=gif || png
        ? await (await import('../svg/gif')).exportRaster(source,options,controller.signal,gif ? fps : 0,progress)
        : new Blob([await (await import('../svg/export')).exportSVG(source,animated,progress,controller.signal,animated && fixed ? hz : 0)],{type:'image/svg+xml'})
      if (controller.signal.aborted) return
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob)
      link.download=drawing.name+(png?'.png':gif?'.gif':animated?' animated.svg':'.svg')
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      dialog.current?.close()
    } catch (e) {
      if (!controller.signal.aborted) report(e instanceof Error?e.message:'Unable to export.')
    } finally {
      if (job.current===controller) progress(undefined)
    }
  }
  return <>
    <button title="Export" disabled={!doc.nodes.length} onClick={()=>{
      select(false);show(true);report('');dialog.current?.showModal()
    }}><Download/>Export</button>
    <dialog ref={dialog} aria-label="Export artwork" className="export" onClose={()=>{job.current?.abort();show(false)}}>
      {open && <>
        <h2>Export artwork<button aria-label="Close export" onClick={()=>dialog.current?.close()}><X/></button></h2>
        <div className="raster-pane">
        <canvas ref={canvas} className="raster-preview" style={{visibility:size?'visible':'hidden'}} aria-label="Raster preview"/>
        {warning ? <p role="alert">{warning}</p> : <p className="raster-size">{previewRate?'GIF':'PNG'} · {size?size+' × '+size+' px':'Measuring…'}</p>}
        {!!selection.length && <label className="row">Selection only<input type="checkbox" disabled={busy} checked={partial}
          onChange={()=>{select(!partial);report('')}}/></label>}
        <p>Transparent background · Guides hidden · Editable data in SVG</p>
        {playbackDoc(drawing)!==drawing && <p role="alert">Moving crossings will be joined. Use the static image to preserve resting gaps.</p>}
        </div>
        <div className="export-controls">
        {busy ? <><progress value={percent} max={100}/><button onClick={()=>dialog.current?.close()}>Cancel</button></> : <>
          {error && <p role="alert">{error}</p>}
          {error.includes("common loop") && active && <button onClick={()=>save(gifError?'gif':'animated',true)}>{gifError?'Export GIF':'Export'} with synchronized 8 s loop</button>}
          <button onClick={()=>save('svg')}>Static SVG image</button>
          {active && <>
            <label className="row">Fixed frame rate<input type="checkbox" checked={fixed} onChange={()=>setFixed(!fixed)}/></label>
            {fixed && <label className="field">Frame rate (Hz)
              <input type="number" min="24" max="240" step="1" value={hz || ''} onChange={e=>rate(Number(e.target.value))}/>
            </label>}
            <p>{fixed?'24–240 Hz · Higher rates increase file size.':'Smooth playback at the viewer’s refresh rate.'}</p>
          </>}
          <button disabled={!active || invalid} onClick={()=>save('animated')}>Animated SVG</button>
          <fieldset className="raster-settings">
            <legend>PNG &amp; GIF</legend>
            {active && <label className="row">Preview GIF<input type="checkbox" checked={animate} onChange={()=>setAnimate(!animate)}/></label>}
            <label className="row">Style<select value={style} onChange={e=>{
              const name=e.target.value
              setStyle(name)
              configure({...options,...(name==='Custom'?{soft:false}:presets[name as keyof typeof presets])})
            }}>{[...Object.keys(presets),'Custom'].map(name=><option key={name}>{name}</option>)}</select></label>
            <label className="row">Units per pixel<input type="number" min=".01" step="any" value={options.units || ''}
              onChange={e=>{report('');configure({...options,units:e.target.valueAsNumber})}}/></label>
            <label className="row">Dithering<select value={options.dither} onChange={e=>{
              setStyle('Custom')
              configure({...options,soft:false,dither:e.target.value as Raster['dither']})
            }}>{Object.keys(strengths).map(name=><option key={name}>{name}</option>)}</select></label>
            <label className="row">Colors<select value={options.colors} onChange={e=>{
              setStyle('Custom')
              configure({...options,soft:false,colors:Number(e.target.value)})
            }}>{[0,32,16,8,4].map(n=><option key={n} value={n}>{n || 'Original'}</option>)}</select></label>
            <p>Higher units per pixel make smaller files. Max 2048 × 2048 px.</p>
          </fieldset>
          <button onClick={()=>save('png')}>Static PNG</button>
          <button disabled={!active || invalid} onClick={()=>save('gif')}>Animated GIF</button>
          {active ? <p>Transparent GIF · {fixed?Math.min(hz,50):25} fps target · Loops forever</p>
            : <p>Enable an effect in Animation for animated exports.</p>}
        </>}
        </div>
      </>}
    </dialog>
  </>
}
