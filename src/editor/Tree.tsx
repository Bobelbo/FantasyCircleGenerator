import { produce } from 'immer'
import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight, CircleDashed, Eye, EyeOff, FolderPlus, FolderMinus, Repeat2, FlipHorizontal2, MapPin } from 'lucide-react'
import type { Artwork, Shape } from '../contracts'
import { group, ungroup, moveLayer, toggleLayer } from './commands'
import { select, commit } from './session'
import { ShapeIcon, Button } from './App'

export function Tree({ doc, selection, renaming, rename, finishRename }: {
  doc: Artwork, selection: string[], renaming?: string, rename: (id: string) => void,
  finishRename: (node: Shape, name: string) => void
}) {
  const [drop, mark] = useState('')
  const children = new Map<string | undefined, Shape[]>()
  for (const n of doc.nodes) {
    if (!children.has(n.parentId)) children.set(n.parentId, [])
    children.get(n.parentId)!.unshift(n)
  }
  function rows(parent?: string, level = 0): React.ReactNode {
    return children.get(parent)?.map(n => {
      const folder = n.type === 'circle' && n.kind === 'Group'
      return <Fragment key={n.id}>
        <div className="layer" style={{ paddingLeft: Math.min(level, 6) * 10 }}
          draggable={renaming !== n.id}
          onDragStart={e => e.dataTransfer.setData('layer', n.id)}
          onDragEnd={() => mark('')}
          onDragOver={e => {
            e.preventDefault()
            const box = e.currentTarget.getBoundingClientRect()
            const y = (e.clientY - box.top) / box.height
            mark(n.id + (folder && y > .25 && y < .75 ? 'inside' : y < .5 ? 'above' : 'below'))
          }}
          data-drop={drop.startsWith(n.id) ? drop.slice(n.id.length) : undefined}
          onDrop={e => {
            e.preventDefault()
            mark('')
            const style = e.dataTransfer.getData('style')
            if (style && doc.styles?.[style]) {
              commit(produce(doc, d => { d.nodes.find(row => row.id === n.id)!.styleId = style }), n.id)
              return
            }
            const id = e.dataTransfer.getData('layer')
            if (id && id !== n.id) moveLayer(id, n.id, drop.slice(n.id.length) as 'inside'|'below'|'above')
          }}>
          {folder && <Button name={(n.collapsed ? 'Expand ' : 'Collapse ') + n.name}
            onClick={() => toggleLayer(n.id, 'collapsed')}>{n.collapsed ? <ChevronRight /> : <ChevronDown />}</Button>}
          {renaming === n.id ?
            <input aria-label="Layer name" defaultValue={n.name} autoFocus
              onFocus={e => e.currentTarget.select()}
              onBlur={e => finishRename(n, e.currentTarget.value)}
              onKeyDown={e => {
                if (e.key === 'Escape') e.currentTarget.value = n.name
                if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
              }} /> :
            <button aria-pressed={selection.includes(n.id)}
              onClick={e => select(n.id, e.ctrlKey || e.metaKey || e.shiftKey)}
              onDoubleClick={() => rename(n.id)}>
              <ShapeIcon node={n} /><span title={n.name}>{n.name}</span>
              {n.guide && <CircleDashed aria-label="Guide layer" />}
            </button>}
          <Button name={(n.hidden ? 'Show ' : 'Hide ') + n.name}
            onClick={() => toggleLayer(n.id, 'hidden')}>{n.hidden ? <EyeOff /> : <Eye />}</Button>
        </div>
        {!n.collapsed && rows(n.id, level + 1)}
      </Fragment>
    })
  }
  return <>
    <div className="actions">
      <Button name="Group" onClick={() => group()}><FolderPlus /></Button>
      <Button name="Ungroup" disabled={!doc.nodes.some(n => selection.includes(n.id) && n.type === 'circle' && n.kind === 'Group')}
        onClick={ungroup}><FolderMinus /></Button>
      <Button name="Repeat" disabled={!selection.length} onClick={() => group('around')}><Repeat2 /></Button>
      <Button name="Repeat on snap points" disabled={!selection.length} onClick={() => group('points')}><MapPin /></Button>
      <Button name="Mirror" disabled={!selection.length} onClick={() => group('mirror')}><FlipHorizontal2 /></Button>
    </div>
    <div className="tree">
      {!doc.nodes.length && <p>Draw a circle, polygon or line to add your first layer.</p>}
      {rows()}
      {!!doc.nodes.length && <div className="root-drop" onDragOver={e => e.preventDefault()}
        onDrop={e => {
          const id = e.dataTransfer.getData('layer')
          if (id) moveLayer(id, undefined, 'below')
        }}>Drop at root</div>}
    </div>
  </>
}
