import type { Anchor, Artwork } from '../contracts'

export function targetLabel(doc: Artwork, anchor: Anchor) {
  const host = doc.nodes.find(n => n.id === anchor.hostId)
  if (!host) return 'Missing target'
  const duplicates = doc.nodes.filter(n => n.name === host.name)
  const name = duplicates.length > 1 ? host.name + ' (' + (duplicates.indexOf(host) + 1) + ')' : host.name
  const { index } = anchor
  if (host.type === 'line' && index > 2) return name + ' · Knot ' + (index - 2)
  if (host.type === 'line') return name + ' · ' + ['Midpoint', 'Start', 'End'][index]
  if (host.kind === 'Symbol') return name + ' · ' + ['Middle', 'Top', 'Bottom'][index]
  if (!index) return name + ' · Center'
  if (index > 3000) return name + ' · Intersection ' + (index - 3000)
  if (index > 2000) return name + ' · Inner corner ' + (index - 2000)
  const midpoint = index > 1000
  const number = midpoint ? index - 1000 : index
  const label = midpoint ? 'Midpoint' : host.polygon ? 'Vertex' : 'Point'
  const status = anchor.dormant ? ' (dormant)' : number > host.count ? ' (using ' + host.count + ')' : ''
  return name + ' · ' + label + ' ' + number + status
}
