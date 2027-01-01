import type { Artwork } from '../contracts'
import { duplicate } from './commands'

// Keep the single-layer API on the same implementation as subtree paste.
export function copyLayer(doc: Artwork, id: string) {
  return { doc, id }
}

export function pasteLayer(doc: Artwork, copy: ReturnType<typeof copyLayer>, selected?: string) {
  const result = duplicate(copy.doc,[copy.id],doc,selected)
  return {doc:result.doc,id:result.ids[0]}
}
