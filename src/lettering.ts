import type { CircleNode, Lettering } from './contracts'
import { project } from './core'

// Approximate letter correspondences for decorative use. Icon collections are not alphabets.
const alphabets: Record<string, Record<string, string>> = {
  Norse: { A:'ᚨ',B:'ᛒ',C:'ᚲ',D:'ᛞ',E:'ᛖ',F:'ᚠ',G:'ᚷ',H:'ᚺᚻ',I:'ᛁ',J:'ᛃ',K:'ᚲ',L:'ᛚ',M:'ᛗ',N:'ᚾ',O:'ᛟ',P:'ᛈ',R:'ᚱ',S:'ᛊᛋ',T:'ᛏ',U:'ᚢ',W:'ᚹ',Y:'ᛇ',Z:'ᛉ' },
  'Old English': { A:'ᚪ',B:'ᛒ',C:'ᚳ',D:'ᛞ',E:'ᛖ',F:'ᚠ',G:'ᚷ',H:'ᚻ',I:'ᛁ',J:'ᛄ',K:'ᚳ',L:'ᛚ',M:'ᛗ',N:'ᚾ',O:'ᚩ',P:'ᛈ',R:'ᚱ',S:'ᛋ',T:'ᛏ',U:'ᚢ',W:'ᚹ',Y:'ᚣ' },
  Celtic: { B:'ᚁ',L:'ᚂ',F:'ᚃ',S:'ᚄ',N:'ᚅ',H:'ᚆ',D:'ᚇ',T:'ᚈ',C:'ᚉ',Q:'ᚊ',M:'ᚋ',G:'ᚌ',R:'ᚏ',A:'ᚐ',O:'ᚑ',U:'ᚒ',E:'ᚓ',I:'ᚔ' },
}
const icons: Record<string,string> = {
  Egyptian: '☥𓂀𓆣𓇳𓋹𓊽𓅃𓈖',
  Tarot: '☉☾✧⚖⚔♛♕♜✶',
  Folk: '❈✿✤❖✥❧❀☘',
  Witchcraft: '⛤☽☾⚝☿♀♁♂♃♄',
}
export const traditions = [...Object.keys(alphabets), ...Object.keys(icons)]
export function symbols(tradition: string) {
  return Array.from(icons[tradition] ?? Object.values(alphabets[tradition] ?? {}).join(''))
}
function pool(text: Lettering, char: string) {
  return Array.from((text.traditions ?? traditions).map(t => alphabets[t]?.[char.toUpperCase()] ?? '').join(''))
}
export function unmatched(text: Lettering) {
  return [...new Set(Array.from(text.message).filter(c => /\p{L}/u.test(c) && !pool(text,c).length))]
}
export function choices(text: Lettering, message: string, shuffle = false): Lettering {
  const before = Array.from(text.message)
  const after = Array.from(message)
  let prefix = 0, suffix = 0
  const min = Math.min(before.length, after.length)
  while (prefix < min && before[prefix] === after[prefix]) prefix++
  while (suffix < min - prefix && before.at(-1 - suffix) === after.at(-1 - suffix)) suffix++
  const manual: number[] = []
  const glyphs = after.map((char, i) => {
    const j = i >= after.length - suffix ? before.length - (after.length - i) : i
    const options = pool(text, char)
    const saved = text.glyphs?.[j]
    if (before[j] === char && saved) {
      if (text.manual?.includes(j)) {
        manual.push(i)
        return saved
      }
      if (!shuffle && (options.includes(saved) || (!options.length && saved === char))) return saved
    }
    return options[Math.floor(Math.random() * options.length)] ?? char
  })
  return { ...text, message, glyphs, manual }
}

function metrics(node: CircleNode) {
  const text: Lettering = node.text ?? { message: '✧', size: 24, mode: 'spread' }
  const values = text.glyphs?.length ? text.glyphs : Array.from(text.message)
  const span = Math.min(360, Math.max(0, text.span ?? 360))
  const arc = node.radius * span * Math.PI / 180
  const spacing = Math.max(0, text.spacing ?? 0)
  const count = node.kind === 'Symbol' ? 1 : text.mode === 'compact'
    ? Math.min(2048, Math.floor(arc / Math.max(1,text.size + spacing))) : values.length
  return { text, values, span, arc, spacing, count }
}
export function fit(node: CircleNode) {
  const { text, arc, spacing, values } = metrics(node)
  if (node.kind === 'Symbol' || !values.length) return text.size
  return Math.max(0.1, Math.min(text.size, arc / values.length - spacing))
}
export function layout(node: CircleNode) {
  const { text, values, span, arc, count, spacing } = metrics(node)
  const size = text.size
  const rotation = node.rotation ?? 0
  if (node.kind === 'Symbol') return { glyphs: [{ ...node.center, value: values[0] ?? '✧', rotation }], size, overlap: false }
  const filler = (text.traditions ?? traditions).flatMap(symbols)
  const full = span === 360
  const step = text.mode === 'fixed' ? (size + spacing) * span / Math.max(arc, 0.001) : span / Math.max(1,count)
  const unused = span - step * count
  const start = (text.align === 'end' ? unused : text.align === 'middle' ? unused / 2 : 0) + (full ? 0 : step / 2)
  const glyphs = Array.from({ length: count }, (_,i) => {
    const angle = rotation + start + step * i
    const value = values[i % values.length] ?? filler[i % filler.length] ?? '·'
    return { ...project(node.center, angle, node.radius), value, rotation: angle + (text.flip ? 180 : 0) }
  })
  return { glyphs, size, overlap: count * (size + spacing) > arc + 1e-6 || (text.mode === 'compact' && !count) }
}
