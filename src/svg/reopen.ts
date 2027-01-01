import { artwork } from '../storage'
import { scene } from '../core'

// Never insert SVG markup into the page. Restore only validated MCG document data.
export async function reopen(file: File) {
  if (file.size > 64*1024*1024) throw Error('File exceeds 64 MB.')
  const xml = await file.text()
  if (/<!DOCTYPE/i.test(xml)) throw Error('Unsupported SVG declaration.')
  const root = new DOMParser().parseFromString(xml,'image/svg+xml').documentElement
  const data = root.localName === 'svg' && root.querySelector(':scope > metadata#mcg-v1')?.textContent
  if (!data) throw Error('Choose an SVG exported by Magic Circle.')
  const doc = artwork.parse(JSON.parse(data))
  const ids = new Set(doc.nodes.map(n=>n.id))
  if (!doc.name.trim() || ids.size !== doc.nodes.length || ids.size > 5000) throw Error('Invalid drawing.')
  const paints = [...Object.values(doc.styles ?? {}),...doc.nodes.map(n=>n.paint)]
  for (const p of paints) for (const color of [p?.fill,p?.stroke]) {
    if (color && !/^(none|#[0-9a-f]{3,8})$/i.test(color)) throw Error('Unsupported paint.')
  }
  for (const n of doc.nodes) {
    if (n.parentId && !ids.has(n.parentId) || (n.scale ?? 1)<=0 ||
        n.type==='circle' && (n.count>360 || (n.repeat?.count ?? 0)>20000 || (n.turns ?? 0)>1000)) throw Error('Invalid shape.')
  }
  if (scene(doc).truncated) throw Error('Too many instances.')
  return doc
}
