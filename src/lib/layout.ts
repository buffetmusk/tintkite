import type { Obj, PageData } from './types'
/** Pure geometry and colour helpers. No DOM, so they are unit-tested directly. */
const rad = (a: number) => (a * Math.PI) / 180
export function centerOf(o: Obj) {
  const w = (o.width ?? 0) * (o.scaleX ?? 1), h = (o.height ?? 0) * (o.scaleY ?? 1), a = rad(o.angle ?? 0)
  return { x: o.left + (w / 2) * Math.cos(a) - (h / 2) * Math.sin(a), y: o.top + (w / 2) * Math.sin(a) + (h / 2) * Math.cos(a), w, h, a }
}
export function placeAt(o: Obj, cx: number, cy: number): Obj {
  const c = centerOf({ ...o, left: 0, top: 0 })
  return { ...o, left: cx - c.x, top: cy - c.y }
}
/** Re-fit one object from page size W×H to W2×H2. Backgrounds cover; everything else keeps its proportions. */
export function refit(o: Obj, W: number, H: number, W2: number, H2: number): Obj {
  const c = centerOf(o), rx = W2 / W, ry = H2 / H, s = Math.min(rx, ry)
  const wide = c.w >= W * 0.98, tall = c.h >= H * 0.98
  if (wide || tall) {
    if (String(o.type).toLowerCase() === 'rect' && !o.angle)
      return { ...o, left: o.left * rx, top: o.top * ry, scaleX: (o.scaleX ?? 1) * rx, scaleY: (o.scaleY ?? 1) * ry }
    if (wide && tall) { const k = Math.max(rx, ry); return placeAt({ ...o, scaleX: (o.scaleX ?? 1) * k, scaleY: (o.scaleY ?? 1) * k }, c.x * rx, c.y * ry) }
  }
  // Keep the distance to the nearest edge in scaled units, so margins stay consistent in the new shape.
  const pin = (p: number, size: number, D: number, D2: number) => {
    const t = p / D
    if (t < 0.36) return Math.max(p * s, (p - size / 2) * s + (size * s) / 2)
    if (t > 0.64) return D2 - (D - p) * s
    return t * D2
  }
  // The group is centred when one axis has spare room, so parts stay together instead of drifting apart.
  const spareX = W2 - W * s, spareY = H2 - H * s
  const nx = spareX > W * s * 0.6 ? c.x * s + spareX / 2 : pin(c.x, c.w, W, W2)
  const ny = spareY > H * s * 0.25 ? c.y * s + spareY / 2 : pin(c.y, c.h, H, H2)
  return placeAt({ ...o, scaleX: (o.scaleX ?? 1) * s, scaleY: (o.scaleY ?? 1) * s }, nx, ny)
}
/** Where a point near an edge, a corner or the middle of one page belongs on a page of another size, and how much to scale by. */
export function samePlace(x: number, y: number, W: number, H: number, W2: number, H2: number) {
  const k = Math.min(W2 / W, H2 / H), pin = (p: number, D: number, D2: number) => p < D * 0.36 ? p * k : p > D * 0.64 ? D2 - (D - p) * k : (p / D) * D2
  return { x: pin(x, W, W2), y: pin(y, H, H2), k }
}
export function refitPage(p: PageData, W: number, H: number, W2: number, H2: number): PageData {
  let bg = p.background
  if (bg?.coords) { const c = bg.coords; bg = { ...bg, coords: { ...c, x1: c.x1 * W2 / W, x2: c.x2 * W2 / W, y1: c.y1 * H2 / H, y2: c.y2 * H2 / H } } }
  return { background: bg, objects: p.objects.map(o => refit(o, W, H, W2, H2)) }
}

export function toRgb(c: any): [number, number, number] | null {
  if (typeof c !== 'string') return null
  let m = c.match(/^#([0-9a-f]{3,8})$/i)
  if (m) { let h = m[1]; if (h.length < 6) h = [...h].map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as any }
  m = c.match(/^rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(',').map(Number); return v[3] === 0 ? null : [v[0], v[1], v[2]] }
  return null
}
export const toHex = (c: any) => { const r = toRgb(c); return r ? '#' + r.map(v => Math.round(v).toString(16).padStart(2, '0')).join('') : '' }
export function luminance(c: string) {
  const r = toRgb(c); if (!r) return 1
  const [a, b, d] = r.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * a + 0.7152 * b + 0.0722 * d
}
export function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }

const COLOR_KEYS = ['fill', 'stroke', 'backgroundColor', 'textBackgroundColor']
function walk(v: any, fn: (hex: string) => string): any {
  if (Array.isArray(v)) return v.map(x => walk(x, fn))
  if (v && typeof v === 'object') {
    const out: Obj = {}
    for (const k in v) {
      const isColor = COLOR_KEYS.includes(k) || k === 'color' || k === 'background'
      if (k === 'colors' && Array.isArray(v[k])) out[k] = v[k].map((c: string) => fn(toHex(c)) || c)
      else if (k === 'clipPath' || k === 'filters') out[k] = v[k]
      else out[k] = isColor && typeof v[k] === 'string' && toHex(v[k]) ? fn(toHex(v[k])) : walk(v[k], fn)
    }
    return out
  }
  return v
}
export function colorsOf(p: PageData): string[] {
  const n = new Map<string, number>(); walk(p, c => { n.set(c, (n.get(c) ?? 0) + 1); return c })
  return [...n].sort((a, b) => b[1] - a[1]).map(x => x[0])
}
export const swapColors = (p: PageData, map: Record<string, string>): PageData => walk(p, c => map[c] ?? c)
/** Match old colours to a new palette by lightness order, so dark text stays dark and light grounds stay light. */
export function paletteMap(old: string[], next: string[]): Record<string, string> {
  const a = [...old].sort((x, y) => luminance(x) - luminance(y)), b = [...next].sort((x, y) => luminance(x) - luminance(y))
  return Object.fromEntries(a.map((c, i) => [c, b[a.length < 2 ? 0 : Math.round((i * (b.length - 1)) / (a.length - 1))]]))
}

export function parseCsv(src: string): Record<string, string>[] {
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (q) { if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (c !== '\r') cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  const [head, ...body] = rows.filter(r => r.some(x => x.trim()))
  return head ? body.map(r => Object.fromEntries(head.map((h, i) => [h.trim().replace(/^\uFEFF/, ''), (r[i] ?? '').trim()]))) : []
}
export function fillFields(p: PageData, row: Record<string, string>): PageData {
  const go = (o: Obj): Obj => ({ ...o,
    ...(typeof o.text === 'string' ? { text: o.text.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m: string, k: string) => row[k] ?? m) } : {}),
    ...(Array.isArray(o.objects) ? { objects: o.objects.map(go) } : {}) })
  return { ...p, objects: p.objects.map(go) }
}

/** New bottom-to-top order after moving the picked layers. They keep their own order and move as one. */
export function restack(n: number, picked: Set<number>, to: 'front' | 'back' | 'up' | 'down') {
  const a = Array.from({ length: n }, (_, i) => i), rest = a.filter(i => !picked.has(i)), mine = a.filter(i => picked.has(i))
  if (to === 'front') return [...rest, ...mine]
  if (to === 'back') return [...mine, ...rest]
  const swap = (i: number, j: number) => { if (picked.has(a[i]) && !picked.has(a[j])) [a[i], a[j]] = [a[j], a[i]] }
  if (to === 'up') for (let i = n - 2; i >= 0; i--) swap(i, i + 1); else for (let i = 1; i < n; i++) swap(i, i - 1)
  return a
}
/** One press of an arrow key: a whole pixel, or more when the page is zoomed out so far that a pixel would not show. */
export const nudgeStep = (zoom: number) => Math.max(1, Math.round(1 / zoom))

export interface Box { l: number; t: number; w: number; h: number }
/** Snap a moving box to other boxes and the page. Returns the shift and the guide lines to draw. */
export function snap(m: Box, others: Box[], tol: number) {
  const pts = (b: Box, ax: 'x' | 'y') => ax === 'x' ? [b.l, b.l + b.w / 2, b.l + b.w] : [b.t, b.t + b.h / 2, b.t + b.h]
  const best = (ax: 'x' | 'y') => {
    let d = tol, at: number | null = null, shift = 0
    for (const o of others) for (const p of pts(o, ax)) for (const q of pts(m, ax)) if (Math.abs(p - q) < d) { d = Math.abs(p - q); at = p; shift = p - q }
    return { at, shift }
  }
  const x = best('x'), y = best('y')
  return { dx: x.shift, dy: y.shift, x: x.at, y: y.at }
}
