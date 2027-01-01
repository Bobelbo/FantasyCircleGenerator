import Dexie, { type Table } from 'dexie'
import { z } from 'zod'
import type { Artwork, Saved, StorageSession, Workspace } from '../contracts'

const point = z.object({ x: z.number(), y: z.number() })
const anchor = z.object({
  occurrence: z.string().optional(),
  hostId: z.string(),
  index: z.number().int().nonnegative(),
  dormant: point.optional(),
})
const endpoint = point.extend({ bearing: z.number().optional(), anchor: anchor.optional() })
const paint = z.object({
  stroke: z.string().optional(), fill: z.string().optional(),
  width: z.number().optional(), opacity: z.number().optional(),
})
const ids = z.array(z.string())
const repeat = z.object({
  fixed: z.array(point.extend({ angle: z.number(), slot: z.number().optional() })).optional(),
  mode: z.enum(['around','points','mirror']), count: z.number().int(),
  span: z.number().optional(), start: z.number().optional(), offset: z.number().optional(),
  scale: z.number().optional(), rotation: z.number().optional(), hostId: z.string().optional(),
  points: z.enum(['tips','midpoints','intersections','inner']).optional(),
  every: z.number().optional(), first: z.number().optional(), custom: z.array(z.number()).optional(),
})
const text = z.object({
  message: z.string(), size: z.number(), mode: z.enum(['spread','compact','fixed']),
  span: z.number().optional(), spacing: z.number().optional(), align: z.enum(['start','middle','end']).optional(),
  traditions: ids.optional(), glyphs: ids.optional(), manual: z.array(z.number()).optional(), flip: z.boolean().optional(),
})
const curve = z.object({
  knots: z.array(z.object({ point: endpoint, in: point, out: point, smooth: z.boolean().optional() })),
  out: point, in: point, extendStart: z.number().optional(), extendEnd: z.number().optional(),
})
const effectFields = z.object({
  seconds: z.number().positive(), phase: z.number(), reverse: z.boolean().optional(),
  low: z.number(), high: z.number(), smoothing: z.number().min(0).max(100),
})
const effect = effectFields.extend({
  low: z.number().nonnegative(), high: z.number().nonnegative(),
}).optional()
const pulse = effectFields.extend({
  target: z.enum(['scale','rotation','offset','opacity']).optional(),
  bearing: z.number().optional(),
}).refine(({ target = 'scale', low, high }) => {
  if (low > high) return false
  if (target === 'scale') return low > 0
  if (target === 'opacity') return low >= 0 && high <= 100
  return true
}, { message: 'Invalid Pulse bounds.' }).optional()
const base = z.object({
  motion: z.object({ Spin: effect, Orbit: effect, Pulse: pulse, Flash: effect }).optional(),
  rotation: z.number().optional(), id: z.string(), name: z.string(), pinned: z.boolean().optional(), guide: z.boolean(),
  parentId: z.string().optional(), hidden: z.boolean().optional(), collapsed: z.boolean().optional(),
  scale: z.number().optional(), lockWidth: z.boolean().optional(), lockSpacing: z.boolean().optional(),
  paint: paint.optional(), styleId: z.string().optional(), hideBelow: z.boolean().optional(), showThrough: ids.optional(),
})
export const artwork = z.object({
  styles: z.record(z.string(), paint).optional(),
  weaves: z.array(z.object({
    ids, gap: z.number(), rule: z.enum(['joined','alternate','flip','left','right','over','under']),
  })).optional(),
  version: z.literal(1),
  id: z.string().min(1),
  name: z.string(),
  nodes: z.array(z.discriminatedUnion('type', [
    base.extend({
      type: z.literal('circle'),
      center: endpoint,
      polygon: z.literal(true).optional(),
      shift: point.optional(),
      kind: z.enum(['Arc','Star','Spiral','Dot','Petal','Leaf','Symbol','Band','Group']).optional(),
      bend: z.number().optional(), rounding: z.number().optional(), hiddenEdges: z.array(z.number()).optional(),
      span: z.number().optional(), inner: z.number().optional(), step: z.number().optional(), turns: z.number().optional(),
      left: z.number().optional(), right: z.number().optional(), repeat: repeat.optional(), text: text.optional(),
      radiusAnchor: anchor.optional(),
      radius: z.number().nonnegative(),
      count: z.number().int().nonnegative(),
    }),
    base.extend({
      type: z.literal('line'), start: endpoint, end: endpoint, path: curve.optional(),
      direction: z.object({ angle: z.number(), length: z.number().nonnegative() }).optional(),
    }),
  ])),
})
const saved = z.object({ doc: artwork, revision: z.number().int().positive() })
const workspaceSchema = z.object({
  tabs: z.array(z.string()),
  activeId: z.string(),
  views: z.record(z.string(), z.object({
    x: z.number(),
    y: z.number(),
    zoom: z.number().positive(),
    showGuides: z.boolean(),
  })),
})

interface WindowRecord {
  id: string
  updated: number
  workspace: Workspace
}

const db = new Dexie('mcg') as Dexie & {
  drafts: Table<Saved, string>
  windows: Table<WindowRecord, string>
}
db.version(1).stores({ drafts: 'doc.id', windows: 'id, updated' })

// Browsers release this lock even when a renderer exits unexpectedly.
function claim(id: string): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.locks) return Promise.resolve(true)
  return new Promise((resolve, reject) => {
    navigator.locks.request('mcg:' + id, { ifAvailable: true }, lock => {
      resolve(Boolean(lock))
      if (lock) {
        return new Promise<void>(release => {
          window.addEventListener('pagehide', () => release(), { once: true })
        })
      }
    }).catch(reject)
  })
}

async function windowId() {
  const records = await db.windows.orderBy('updated').reverse().primaryKeys()
  const previous = typeof window !== 'undefined' && sessionStorage.getItem('mcg.window')
  if (previous && await claim(previous)) return previous
  for (const id of records) {
    if (await claim(id)) return id
  }
  const id = crypto.randomUUID()
  await claim(id)
  return id
}

function remap(workspace: Workspace, from: string, to: string) {
  const view = workspace.views[from]
  if (view) {
    workspace.views[to] = view
    delete workspace.views[from]
  }
  workspace.tabs = workspace.tabs.map(id => id === from ? to : id)
  if (workspace.activeId === from) workspace.activeId = to
}

export async function openStorage(): Promise<StorageSession> {
  const id = await windowId()
  if (typeof window !== 'undefined') sessionStorage.setItem('mcg.window', id)
  const revisions = new Map<string, number>()
  const listed = new Map<string, number>()
  const copies = new Map<string, string>()
  const queues = new Map<string, Promise<void>>()
  const failures = new Map<string, unknown>()

  function enqueue<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const result = Promise.resolve(queues.get(key)).then(operation)
    const tail = result.then(
      () => { failures.delete(key) },
      error => { failures.set(key, error) },
    )
    queues.set(key, tail)
    void tail.then(() => {
      if (queues.get(key) === tail) queues.delete(key)
    })
    return result
  }

  function putWorkspace(workspace: Workspace) {
    return db.windows.put({ id, updated: Date.now(), workspace })
  }

  return {
    async list() {
      return (await db.drafts.toArray()).map(row => {
        listed.set(row.doc.id, row.revision)
        return saved.parse(row).doc
      })
    },
    async manage(id, replacement) {
      const expected = revisions.get(id) ?? listed.get(id)
      await db.transaction('rw', db.drafts, db.windows, async () => {
        const row = await db.drafts.get(id)
        if (!row || row.revision !== expected) throw new Error('This drawing changed elsewhere. Reopen it before editing.')
        if (replacement) {
          if (replacement.id !== id) throw new Error('Document ID mismatch')
          await db.drafts.put({ doc: artwork.parse(replacement), revision: row.revision + 1 })
          return
        }
        await db.drafts.delete(id)
        await db.windows.toCollection().modify(record => {
          const ws = record.workspace
          ws.tabs = ws.tabs.filter(tab => tab !== id)
          delete ws.views[id]
          if (ws.activeId === id) ws.activeId = ws.tabs[0] ?? ''
        })
      })
      if (replacement) {
        revisions.set(id, expected! + 1)
      } else {
        revisions.delete(id)
        listed.delete(id)
      }
    },
    async load(id) {
      const row = saved.parse(await db.drafts.get(id))
      revisions.set(id, row.revision)
      return row.doc
    },
    async restore() {
      return db.transaction('r', db.windows, db.drafts, async () => {
        const record = await db.windows.get(id)
        if (!record) return { workspace: null, documents: [] }
        const workspace = workspaceSchema.parse(record.workspace)
        const rows = await db.drafts.bulkGet(workspace.tabs)
        const documents = rows.flatMap(row => row ? [saved.parse(row)] : [])
        workspace.tabs = documents.map(d => d.doc.id)
        if (!workspace.tabs.includes(workspace.activeId)) workspace.activeId = workspace.tabs[0] ?? '' 
        for (const { doc, revision } of documents) revisions.set(doc.id, revision)
        return { workspace, documents }
      })
    },

    async save(input: Artwork) {
      const snapshot = artwork.parse(input)
      return enqueue('draft:' + snapshot.id, async () => {
        const target = copies.get(snapshot.id) ?? snapshot.id
        const expected = revisions.get(target) ?? 0
        const result = await db.transaction('rw', db.drafts, db.windows, async () => {
          const current = await db.drafts.get(target)
          const conflict = (current?.revision ?? 0) !== expected
          const doc = { ...snapshot, id: conflict ? crypto.randomUUID() : target }
          const revision = conflict ? 1 : expected + 1
          if (current && !conflict) {
            await db.drafts.put({ doc, revision })
          } else {
            // Recover the new tab even if the editor exits before saving its view.
            await db.drafts.add({ doc, revision })
            const record = await db.windows.get(id)
            const workspace = record?.workspace ?? { tabs: [], activeId: doc.id, views: {} }
            if (workspace.tabs.includes(target)) remap(workspace, target, doc.id)
            else workspace.tabs.push(doc.id)
            workspace.views[doc.id] ??= { x: 0, y: 0, zoom: 1, showGuides: true }
            await putWorkspace(workspace)
          }
          return { doc, revision }
        })
        revisions.set(result.doc.id, result.revision)
        if (result.doc.id !== target) {
          copies.set(snapshot.id, result.doc.id)
          copies.set(target, result.doc.id)
        }
        return result
      })
    },

    async saveWorkspace(input) {
      const workspace = workspaceSchema.parse(input)
      const pending = [...queues.values()]
      return enqueue('workspace', async () => {
        await Promise.all(pending)
        for (const [from, to] of copies) {
          if (workspace.tabs.includes(from)) remap(workspace, from, to)
        }
        for (const tab of workspace.tabs) {
          if (!revisions.has(tab)) throw new Error('Draft has not been saved: ' + tab)
        }
        await putWorkspace(workspace)
      })
    },

    async flush() {
      await Promise.all(queues.values())
      if (failures.size) throw failures.values().next().value
    },
  }
}
