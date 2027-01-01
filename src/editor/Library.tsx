import { useRef, useState } from 'react'
import { reopen } from '../svg/reopen'
import { GraduationCap, Upload, Plus, Ellipsis, Trash2 } from 'lucide-react'
import type { Artwork } from '../contracts'
import { manageCircle, addTab, openDoc, useSession } from './session'

import { activeEffects } from '../core/motion'
import { generate } from './generate'
import { Preview } from '../svg/ArtworkView'

const example=generate({seed:'LUNA4327',stages:4,complexity:75,movement:'High'})
for (const {effect} of activeEffects(example)) effect.seconds*=4

export default function Library({landing,onTutorial}:{landing:boolean,onTutorial:(key:string)=>void}) {
  const { tabs, library } = useSession()
  const docs = new Map(library.map(doc => [doc.id, doc]))
  for (const t of tabs) docs.set(t.doc.id, t.doc)
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const [problem,report] = useState('')
  const [tutorial,teach]=useState(false)
  function create() {
    teach(false)
    setName('')
    dialog.current?.showModal()
  }
  return <div className={landing?'landing':'library'}>
    {landing && <div className="landing-art"><Preview doc={example} animate/></div>}
    <div className={landing?'landing-copy':'row library-bar'}>
      {landing ? <>
        <h1>Magic Circle</h1>
        <p>An SVG editor for drawing fantasy magic circles and magic circuits on a polar grid.</p>
        <p>Draw, animate, and export right in your browser. Your work stays on this device and saves automatically to your local library.</p>
        <p>In Library, reopen a static or animated SVG exported here to keep editing. Use PNG or GIF to share the finished artwork.</p>
        <button className="start-circle" onClick={create}><Plus/>New circle</button>
        <button onClick={()=>{create();teach(true)}}><GraduationCap/>Tutorial</button>
      </> : <><h1>Library</h1>
      <button onClick={()=>file.current?.click()}><Upload/>Open editor SVG</button></>}
      <input hidden type="file" accept=".svg,image/svg+xml" ref={file} onChange={async event=>{
        const selected=event.target.files?.[0]
        event.target.value=''
        if (!selected) return
        try {
          report('')
          const drawing=await reopen(selected)
          addTab(drawing.name,drawing)
        } catch { report('Could not read editable artwork. Choose an SVG exported by Magic Circle with valid editor data.') }
      }}/>
    </div>
    {problem && <p role="alert">{problem}</p>}
    {!landing && <div className="tiles">
      <button className="tile new" onClick={create}>
        <span><Plus />New circle</span>
      </button>
      {[...docs.values()].sort((a,b) => a.name.localeCompare(b.name)).map(doc =>
        <div className="card" key={doc.id}>
          <button className="tile" onClick={() => openDoc(doc.id)}>
            <span><Preview doc={doc} animate /><strong>{doc.name}</strong></span>
          </button>
          <Properties doc={doc} />
        </div>)}
    </div>}
    <dialog ref={dialog} aria-label="New circle">
      <form onSubmit={event => {
        event.preventDefault()
        if (!name.trim()) return
        dialog.current?.close()
        const key=addTab(name)
        if (tutorial && key) onTutorial(key)
      }}>
        <h2>New circle</h2>
        {tutorial && <p>Step 1 of 8 · Name your first circle and choose Create circle. You’ll draw a hexagon inside it, and your work will save to Library.</p>}
        <label>Circle name<input autoFocus maxLength={80} required value={name}
          onChange={event => setName(event.target.value)} /></label>
        <div className="row"><button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
          <button disabled={!name.trim()} type="submit">Create circle</button></div>
      </form>
    </dialog>
  </div>
}

function Properties({ doc }: { doc: Artwork }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(doc.name)
  const [open,show] = useState(false)
  const [deleting, confirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const title = deleting ? 'Delete circle' : 'Circle properties'
  async function submit() {
    setBusy(true)
    try {
      await manageCircle(doc.id, deleting ? null : { ...doc, name: name.trim() })
      dialog.current?.close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save library changes.')
    } finally { setBusy(false) }
  }
  return <>
    <button className="manage" aria-label={'Manage ' + doc.name} title="Rename or delete"
      onClick={() => {
        show(true)
        setName(doc.name)
        setError('')
        confirmDelete(false)
        dialog.current?.showModal()
      }}><Ellipsis /></button>
    <dialog ref={dialog} aria-label={title} onClose={()=>show(false)} onCancel={e => { if (busy) e.preventDefault() }}>
      <form onSubmit={e => { e.preventDefault(); if (!busy) void submit() }}>
        <h2>{title}</h2>
        {deleting ? <p>Permanently delete “{doc.name}” from the library and close its editor? This cannot be undone.</p> :
          <>
            {open && <div className="sample"><Preview doc={doc} /></div>}
            <label>Circle name<input required maxLength={80} value={name}
              onChange={e => setName(e.target.value)} /></label>
          </>}
        {error && <p role="alert">{error}</p>}
        <div className="row">
          {!deleting && <button type="button" className="danger" disabled={busy}
            onClick={() => confirmDelete(true)}><Trash2 />Delete</button>}
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className={deleting ? 'danger' : ''} disabled={busy || (!deleting && !name.trim())}>
            {deleting ? 'Delete circle' : 'Save changes'}
          </button>
        </div>
      </form>
    </dialog>
  </>
}
