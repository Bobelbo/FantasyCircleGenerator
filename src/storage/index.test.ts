import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, expect, it, vi } from 'vitest'
import type { Artwork } from '../contracts'
import { artwork, openStorage } from './index'

function draft(id: string): Artwork {
  return { version: 1, id, name: 'Untitled', nodes: [] }
}

const view = { x: 5, y: 9, zoom: 2, showGuides: false }

afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  await Dexie.delete('mcg')
})

it('skips a live window and restores its workspace after closing', async () => {
  const held = new Set<string>()
  const locks = {
    async request(key: string, _options: unknown, run: (lock: object | null) => Promise<void>) {
      if (held.has(key)) return run(null)
      held.add(key)
      await run({})
      held.delete(key)
    },
  }
  const page = new EventTarget()
  vi.stubGlobal('window', page)
  vi.stubGlobal('navigator', { locks })
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} })
  const first = await openStorage()
  const a = await first.save(draft('a'))
  const second = await openStorage()
  expect(await second.restore()).toEqual({ workspace: null, documents: [] })
  const b = await second.save(draft('b'))
  page.dispatchEvent(new Event('pagehide'))
  await Promise.resolve()
  const reopened = await Promise.all([openStorage(), openStorage()])
  const restored = await Promise.all(reopened.map(session => session.restore()))
  expect(restored.map(result => result.documents)).toEqual(expect.arrayContaining([[a], [b]]))
})

it('recovers independent drafts, ordered tabs and views after queued writes', async () => {
  const session = await openStorage()
  expect(await session.restore()).toEqual({ workspace: null, documents: [] })
  const a = draft('a')
  const b = draft('b')
  b.nodes.push({
    id: 'line', type: 'line', name: 'Line', guide: false,
    start: { x: 0, y: 0, anchor: { hostId: 'ring', index: 10, dormant: { x: 1, y: 7 } } },
    end: { x: 2, y: 3 },
  })
  const workspace = { tabs: ['b', 'a'], activeId: 'a', views: { a: view, b: { ...view, x: 1 } } }
  const writes = [
    session.save(a),
    session.save(b),
    session.save({ ...a, name: 'Edited' }),
    session.saveWorkspace(workspace),
  ]
  await session.flush()
  await Promise.all(writes)
  expect(await (await openStorage()).restore()).toEqual({
    workspace,
    documents: [{ doc: b, revision: 1 }, { doc: { ...a, name: 'Edited' }, revision: 2 }],
  })
})

it('preserves stale edits in one recovery tab including subsequent queued edits', async () => {
  const first = await openStorage()
  const doc = draft('a')
  await first.save(doc)
  const second = await openStorage()
  expect((await second.restore()).documents).toHaveLength(1)
  const latest = await first.save({ ...doc, name: 'Other window' })
  const [copy, next] = await Promise.all([
    second.save({ ...doc, name: 'Mine' }),
    second.save({ ...doc, name: 'Updated' }),
    second.saveWorkspace({ tabs: ['a'], activeId: 'a', views: { a: view } }),
  ])
  expect(copy.doc.id).not.toBe('a')
  expect(next).toEqual({ revision: 2, doc: { ...copy.doc, name: 'Updated' } })
  expect(await second.restore()).toEqual({
    documents: [next],
    workspace: { tabs: [copy.doc.id], activeId: copy.doc.id, views: { [copy.doc.id]: view } },
  })
  await first.saveWorkspace({ tabs: ['a'], activeId: 'a', views: { a: view } })
  expect((await first.restore()).documents).toEqual([latest])
})

it('rolls back interrupted writes and supports retry without skipping revisions', async () => {
  const session = await openStorage()
  const doc = draft('a')
  const committed = await session.save(doc)
  const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
    throw new Error('Write interrupted')
  })
  const edit = { ...doc, name: 'New name' }
  await expect(session.save(edit)).rejects.toThrow('Write interrupted')
  await expect(session.flush()).rejects.toThrow('Write interrupted')
  put.mockRestore()
  expect((await session.restore()).documents).toEqual([committed])
  expect(await session.save(edit)).toEqual({ doc: edit, revision: 2 })
  await session.flush()
})

it('rejects unsupported versions', async () => {
  const session = await openStorage()
  await expect(session.save({ ...draft('a'), version: 2 } as unknown as Artwork)).rejects.toThrow()
})

it('retains renamed polygons, rotations and linked radius targets after reopening', async () => {
  const session = await openStorage()
  const doc = draft('polar')
  doc.nodes.push(
    { id: 'rim', type: 'circle', name: 'Outer rim', guide: true, center: { x: 0, y: 0 },
      radius: 100, rotation: 45, count: 4 },
    { id: 'seal', type: 'circle', polygon: true, name: 'Hexagon', guide: false,
      center: { x: 0, y: 0 }, count: 6, rotation: -30, radius: 80,
      radiusAnchor: { hostId: 'rim', index: 4, dormant: { x: 10, y: 90 } } },
  )
  await session.save(doc)
  expect(await (await openStorage()).load(doc.id)).toEqual(doc)
})

it('recovers signed pulses and exact legacy seconds from local drafts', async () => {
  const doc = draft('motion')
  const legacy = {seconds: 1 / .31, phase: 32, low: 80, high: 120, smoothing: 100}
  const pulses = [
    legacy,
    {...legacy, target:'offset' as const, bearing: -45, low:-20, high:0},
    {...legacy, target:'rotation' as const, low:-60, high:-10},
    {...legacy, target:'opacity' as const, low:0, high:100},
  ]
  doc.nodes = pulses.map((Pulse,index) => ({
    id:String(index), name:'Guide', guide:true, type:'circle', center:{x:0,y:0}, radius:10, count:6,
    motion:{Pulse,Spin:{...legacy,reverse:true}},
  }))
  const session = await openStorage()
  await session.save(doc)
  expect(await (await openStorage()).load(doc.id)).toEqual(doc)
})

it('rejects inverted bounds, invalid scale or opacity, and invalid durations in SVG metadata', () => {
  const doc = draft('invalid')
  const pulse = {seconds:2,phase:0,low:80,high:120,smoothing:100}
  for (const invalid of [
    {low:0}, {target:'scale',low:-1}, {target:'opacity',high:101},
    {target:'opacity',low:-1,high:100}, {target:'offset',high:0},
    {target:'rotation',low:20,high:10}, {target:'unknown'}, {seconds:0}, {seconds:Infinity},
  ]) {
    const node = {type:'line',id:'l',name:'Line',guide:false,start:{x:0,y:0},end:{x:1,y:1},
      motion:{Pulse:{...pulse,...invalid}}}
    expect(artwork.safeParse({...doc,nodes:[node]}).success).toBe(false)
  }
})
