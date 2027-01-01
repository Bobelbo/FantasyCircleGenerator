import { create } from 'zustand'
import type { Artwork, StorageSession, View } from '../contracts'
import { preserveOccurrences } from '../core'
import { openStorage } from '../storage'

export function freshView(): View {
  return { x: 0, y: 0, zoom: 1, showGuides: true }
}

interface Tab {
  key: string
  doc: Artwork
  selection: string[]
  selected?: string
  view: View
  past: Artwork[]
  future: Artwork[]
  status: 'Saving…' | 'Saved' | 'Save failed'
}

interface State {
  hasClipboard: boolean
  library: Artwork[]
  page: 'home' | 'library' | 'editor'
  ready: boolean
  tabs: Tab[]
  active: number
  error?: string
  workspaceFailed: boolean
  notice?: string
}

export const useSession = create<State>(() => ({ hasClipboard: false, page: 'home', ready: false, library: [], tabs: [], active: 0, workspaceFailed: false }))
const { getState, setState } = useSession
let storage: StorageSession
let initialized: Promise<void> | undefined

function tab(doc: Artwork, view = freshView()): Tab {
  // Older files did not record which shape owns the fixed origin.
  const first = doc.nodes[0]
  if (first && first.pinned === undefined) {
    const point = first.type === 'circle' ? first.center : first.start
    if (!point.anchor && !point.x && !point.y) {
      doc = { ...doc, nodes: [{ ...first, pinned: true }, ...doc.nodes.slice(1)] }
    }
  }
  return { key: doc.id, doc, view, selection: [], past: [], future: [], status: 'Saved' }
}

function blank(name: string): Tab {
  return tab({ id: crypto.randomUUID(), name, version: 1, nodes: [] })
}

function update(index: number, changes: Partial<Tab>) {
  const tabs = getState().tabs.slice()
  tabs[index] = { ...tabs[index], ...changes }
  setState({ tabs })
}

let workspaceWrites = Promise.resolve()
function persistWorkspace({ tabs, active }: Pick<State,"tabs"|"active"> = getState()) {
  const workspace = {
    tabs: tabs.map(t => t.doc.id),
    activeId: tabs[active]?.doc.id ?? '',
    views: Object.fromEntries(tabs.map(t => [t.doc.id, t.view])),
  }
  workspaceWrites = workspaceWrites.then(() => storage.saveWorkspace(workspace))
    .then(() => setState({ workspaceFailed: false }))
    .catch(() => setState({ workspaceFailed: true }))
  return workspaceWrites
}

const queues = new Map<string, Promise<void>>()
function save(index: number, snapshot = getState().tabs[index].doc) {
  const { key } = getState().tabs[index]
  update(index, { status: 'Saving…' })
  const pending = (queues.get(key) ?? Promise.resolve()).then(async () => {
    const { doc } = getState().tabs[index]
    const saved = await storage.save({ ...snapshot, id: doc.id, name: doc.name })
    if (saved.doc.id !== doc.id) {
      const latest = getState().tabs[index].doc
      update(index, { doc: { ...latest, id: saved.doc.id, name: saved.doc.name } })
      setState({ notice: 'Another window changed this drawing. Your edits are in a recovery copy.' })
      persistWorkspace()
    }
    if (queues.get(key) === pending) update(index, { status: 'Saved' })
  }).catch(() => update(index, { status: 'Save failed' }))
  queues.set(key, pending)
}

async function initialize() {
  storage = await openStorage()
  const { workspace, documents } = await storage.restore()
  const ids = workspace?.tabs ?? documents.map(s => s.doc.id)
  const tabs = ids.flatMap(id => {
    const entry = documents.find(s => s.doc.id === id)
    return entry ? [tab(entry.doc, workspace?.views[id])] : []
  })
  const active = Math.max(0, tabs.findIndex(t => t.doc.id === workspace?.activeId))
  setState({ tabs, active, ready: true, library: await storage.list(), error: undefined })
  window.addEventListener('beforeunload', event => {
    const state = getState()
    if (state.workspaceFailed || state.tabs.some(t => t.status !== 'Saved')) {
      event.preventDefault()
      event.returnValue = true
    }
    void storage.flush().catch(() => {})
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void storage.flush().catch(() => {})
  })
}

export function start() {
  initialized ??= initialize().catch(() => {
    initialized = undefined
    setState({ error: 'Could not open local storage.' })
  })
}

export function activate(active: number) {
  setState({ active, page: 'editor' })
  persistWorkspace()
}

export function navigate(page: 'home' | 'library') {
  setState({ page })
  if (page === 'home') return
  void storage.list().then(library => setState({ library })).catch(() => setState({ notice: 'Could not refresh library.' }))
}

export async function openDoc(id: string) {
  try {
    if (!getState().tabs.some(t => t.doc.id === id)) {
      const doc = await storage.load(id)
      if (!getState().tabs.some(t => t.doc.id === id)) setState({ tabs: [...getState().tabs, tab(doc)] })
    }
    activate(getState().tabs.findIndex(t => t.doc.id === id))
  } catch { setState({ notice: 'Could not open this circle.' }) }
}

export async function closeTab(key: string) {
  // A removal shifts tab indices, so finish every queued write before splicing.
  await Promise.all(queues.values())
  while (getState().tabs.some(t => t.status === 'Saving…')) await Promise.all(queues.values())
  const state = getState()
  const closing = state.tabs.find(t => t.key === key)
  if (!closing || closing.status !== 'Saved') return
  const tabs = state.tabs.filter(t => t.key !== key)
  const previous = tabs.indexOf(state.tabs[state.active])
  const active = previous >= 0 ? previous : Math.max(0, Math.min(state.active, tabs.length - 1))
  // A reload as soon as the tab disappears must see the committed removal.
  await persistWorkspace({tabs,active})
  const latest=getState()
  if (latest.workspaceFailed) return
  if (latest.tabs!==state.tabs || latest.active!==state.active) {
    await closeTab(key)
    return
  }
  queues.delete(key)
  setState({ tabs, active, page: !tabs.length && latest.page==='editor' ? 'library' : latest.page,
    library: [...latest.library.filter(d => d.id !== closing.doc.id), closing.doc] })
}

export function addTab(name: string, imported?: Artwork) {
  if (!name.trim()) return
  const tabs = [...getState().tabs, imported ? tab({ ...imported, id: crypto.randomUUID() }) : blank(name.trim())]
  setState({ tabs, active: tabs.length - 1, page: 'editor' })
  save(tabs.length - 1)
  persistWorkspace()
  return tabs[tabs.length-1].key
}

export function retry(index: number) {
  save(index)
  persistWorkspace()
}

export function select(selected?: string, additive = false) {
  const { active, tabs } = getState()
  const prior = tabs[active].selection
  const selection = !selected ? [] : !additive ? [selected] : prior.includes(selected)
    ? prior.filter(id => id !== selected) : [...prior, selected]
  update(active, { selection, selected: selection.at(-1) })
}

export function changeView(changes: Partial<View>) {
  const { active, tabs } = getState()
  update(active, { view: { ...tabs[active].view, ...changes } })
  persistWorkspace()
}

export function checkpoint(doc: Artwork) {
  save(getState().active, doc)
}

export function commit(doc: Artwork, selected?: string | string[]) {
  const ids = Array.isArray(selected) ? selected : selected ? [selected] : []
  const selection = ids.filter(id => doc.nodes.some(n => n.id === id))
  const { active, tabs } = getState()
  const current = tabs[active]
  update(active, {
    doc: { ...preserveOccurrences(current.doc, doc), id: current.doc.id, name: current.doc.name },
    selection, selected: selection.at(-1), past: [...current.past.slice(-99), current.doc], future: [],
  })
  save(active)
}

export function history(redo = false) {
  const { active, tabs } = getState()
  const { doc, past, future, selection } = tabs[active]
  const target = (redo ? future : past).at(-1)
  if (!target) return
  const kept = selection.filter(id => target.nodes.some(n => n.id === id))
  update(active, {
    doc: { ...target, id: doc.id, name: doc.name },
    selection: kept, selected: kept.at(-1),
    past: redo ? [...past, doc] : past.slice(0, -1),
    future: redo ? future.slice(0, -1) : [...future, doc],
  })
  save(active)
}

export async function manageCircle(id: string, replacement: Artwork | null) {
  await Promise.all(queues.values())
  await workspaceWrites
  const state = getState()
  const current = state.tabs.find(t => t.doc.id === id)
  if (current && current.status !== 'Saved') throw new Error('Retry the failed save before editing this drawing.')
  await storage.manage(id, replacement)
  const library = state.library.filter(d => d.id !== id)
  if (replacement) {
    library.push(replacement)
    if (current) update(state.tabs.indexOf(current), {
      doc: replacement, past: [...current.past.slice(-99), current.doc], future: [],
    })
    setState({ library })
  } else {
    if (current) queues.delete(current.key)
    const tabs = state.tabs.filter(t => t !== current)
    const active = Math.max(0, tabs.indexOf(state.tabs[state.active]))
    setState({ library, tabs, active })
    persistWorkspace()
  }
}
