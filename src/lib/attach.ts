import { putAsset, shrink } from './db'
import { android } from './platform'
import { isAudio, isVideo } from './video'
/* Things handed to the assistant in the chat: pictures, files and web pages. Pictures can be looked at and placed in the design.
   Only links the person types are opened. The assistant itself has no way to open one. */
export interface Attached { id: string; name: string; kind: 'picture' | 'video' | 'sound' | 'text'; asset?: string; file?: File; w?: number; h?: number; text?: string; look?: string; from?: string }
const LONG = 30000, ext = (n: string) => n.split('.').pop()!.toLowerCase(), clip = (s: string) => (s = s.replace(/[ \t\u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim(), s.length > LONG ? s.slice(0, LONG) + '\n[The rest was left out]' : s)
let n = 0; const id = () => 'file' + ++n
async function picture(b: Blob, name: string, from?: string): Promise<Attached> {
  let src = b
  if (b.type === 'image/svg+xml') { const u = URL.createObjectURL(b), i = new Image(); i.src = u; await i.decode(); const k = 1600 / Math.max(i.naturalWidth || 800, i.naturalHeight || 800), c = document.createElement('canvas'); c.width = (i.naturalWidth || 800) * k; c.height = (i.naturalHeight || 800) * k; c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); src = await new Promise(r => c.toBlob(x => r(x!), 'image/png')) }
  const safe = await shrink(src), im = await createImageBitmap(safe), k = Math.min(1, 1024 / Math.max(im.width, im.height)), c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height)
  return { id: id(), name, kind: 'picture', asset: await putAsset(safe), w: im.width, h: im.height, look: c.toDataURL('image/jpeg', 0.85), from }
}
/** The words inside a Word or PowerPoint file. */
async function office(f: File, parts: RegExp) {
  const { default: Zip } = await import('jszip'), z = await Zip.loadAsync(f), names = Object.keys(z.files).filter(x => parts.test(x)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), out: string[] = []
  for (const x of names) { const d = new DOMParser().parseFromString(await z.files[x].async('text'), 'application/xml'); out.push([...d.getElementsByTagName('*')].filter(e => e.localName === 'p').map(p => [...p.getElementsByTagName('*')].filter(e => e.localName === 't').map(e => e.textContent).join('')).join('\n')) }
  return out.join('\n\n')
}
async function pdf(f: File): Promise<Attached[]> {
  const { readPdf } = await import('./open'), { text, pages, total } = await readPdf(f, 4), pics: Attached[] = []; for (const [i, b] of pages.entries()) pics.push(await picture(b, `${f.name}, page ${i + 1}`))
  return [{ id: id(), name: f.name, kind: 'text', text: clip(text || 'No text inside. See the pictures of its pages.') + (total > pages.length ? `\n[Pictures show the first ${pages.length} of ${total} pages]` : '') }, ...pics]
}
export async function attach(f: File): Promise<Attached[]> {
  const x = ext(f.name)
  if (isVideo(f)) return [{ id: id(), name: f.name, kind: 'video', file: f }]
  if (isAudio(f)) return [{ id: id(), name: f.name, kind: 'sound', file: f }]
  if (f.type.startsWith('image/') || /^(png|jpe?g|webp|gif|avif|bmp|svg)$/.test(x)) return [await picture(x === 'svg' ? new Blob([f], { type: 'image/svg+xml' }) : f, f.name).catch(() => { throw new Error(`${f.name} could not be read.`) })]
  if (x === 'pdf') return pdf(f)
  const bad = () => { throw new Error(`${f.name} could not be read.`) }
  if (x === 'docx') return [{ id: id(), name: f.name, kind: 'text', text: clip(await office(f, /^word\/document\.xml$/).catch(bad)) }]
  if (x === 'pptx') return [{ id: id(), name: f.name, kind: 'text', text: clip(await office(f, /^ppt\/slides\/slide\d+\.xml$/).catch(bad)) }]
  if (f.size > 5e6) throw new Error(`Tintkite cannot read ${f.name}.`)
  const t = await f.text(); if (t.includes('\0') || t.includes('\ufffd')) throw new Error(`Tintkite cannot read ${f.name}. Save it as a PDF first.`)
  return [{ id: id(), name: f.name, kind: 'text', text: clip(/^html?$/.test(x) ? page(t, 'https://localhost/').text : t) }]
}
/* ---------- links ---------- */
export const linksIn = (s: string) => [...new Set([...s.matchAll(/\bhttps?:\/\/[^\s<>"'`]+/gi)].map(m => m[0].replace(/[.,;:!?)\]]+$/, '')))].slice(0, 4)
async function get(url: string): Promise<{ type: string; data: Blob; url: string }> {
  const d = (window as any).tintkiteDesktop
  if (d) { const r = await d.link(url); if (r.error) throw new Error(r.error); return { type: r.type, data: new Blob([r.data], { type: r.type }), url: r.url } }
  if (android) { const { CapacitorHttp } = await import('@capacitor/core'), r = await CapacitorHttp.get({ url, responseType: 'blob', connectTimeout: 15000, readTimeout: 15000 }); if (r.status >= 400) throw new Error('That page did not open'); const type = String(Object.entries(r.headers).find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? '').split(';')[0]; return { type, data: new Blob([Uint8Array.from(atob(r.data), c => c.charCodeAt(0))], { type }), url: r.url || url } }
  const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('That page did not open'); const type = (r.headers.get('content-type') ?? '').split(';')[0]; return { type, data: new Blob([await r.arrayBuffer()], { type }), url: r.url || url }
}
/** Reads a page without running it: a parsed document loads and executes nothing. */
function page(html: string, base: string) {
  const d = new DOMParser().parseFromString(html, 'text/html'), meta = (...k: string[]) => k.map(x => d.querySelector(`meta[property="${x}"],meta[name="${x}"]`)?.getAttribute('content')).find(Boolean) ?? ''
  const title = (meta('og:title') || d.title || '').trim(), about = meta('og:description', 'description'), imgs = [meta('og:image', 'twitter:image'), ...[...d.querySelectorAll('main img, article img, img')].filter(i => !(Number(i.getAttribute('width')) < 120 && i.hasAttribute('width'))).map(i => i.getAttribute('src') || i.getAttribute('data-src') || '')]
  d.querySelectorAll('script,style,noscript,template,svg,nav,footer,iframe').forEach(x => x.remove()); d.querySelectorAll('p,div,li,h1,h2,h3,h4,br,tr,section').forEach(x => x.append('\n'))
  const pics = [...new Set(imgs.filter(s => s && !s.startsWith('data:')).map(s => { try { return new URL(s, base).href } catch { return '' } }).filter(s => /^https?:/.test(s) && !/\.(svg|ico)(\?|$)/i.test(s)))]
  return { title, text: [title, about, (d.querySelector('main, article') ?? d.body)?.textContent ?? ''].join('\n'), pics }
}
export async function readLink(url: string): Promise<Attached[]> {
  const host = (() => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } })()
  try {
    const r = await get(url); if (r.type.startsWith('image/')) return [await picture(r.data, host, url)]
    if (r.type === 'application/pdf') return (await pdf(new File([r.data], host + '.pdf'))).map(a => ({ ...a, from: url }))
    if (!/html|text|json|xml/.test(r.type)) throw new Error('That kind of link cannot be read')
    const p = page(await r.data.text(), r.url), pics = (await Promise.all(p.pics.slice(0, 6).map(u => get(u).then(i => (i.type.startsWith('image/') ? picture(i.data, p.title || host, u) : null)).catch(() => null)))).filter((x): x is Attached => !!x && x.w! >= 160 && x.h! >= 120).slice(0, 4)
    return [{ id: id(), name: p.title || host, kind: 'text', text: clip(p.text), from: url }, ...pics]
  } catch (x: any) { throw new Error(`${host} could not be opened${/^That/.test(x?.message) ? `. ${x.message}.` : '. Save what you need as a picture or PDF and add that.'}`) }
}
/** What the assistant is told about them, and the pictures it sees. */
export function brief(prompt: string, l: Attached[]) {
  if (!l.length) return { text: prompt, looks: [] as string[] }
  const pics = l.filter(a => a.look).slice(0, 8), row = (a: Attached) => `${a.id}: ${a.kind}, "${a.name.slice(0, 120)}"${a.w ? `, ${a.w} × ${a.h} px` : ''}${a.from ? `, from ${a.from}` : ''}${pics.includes(a) ? `, shown as picture ${pics.indexOf(a) + 1}` : ''}`
  return { text: `${prompt}\n\n<attached>\n${l.map(row).join('\n')}\n${l.filter(a => a.text).map(a => `<file id="${a.id}">\n${a.text}\n</file>`).join('\n')}\n</attached>`, looks: pics.map(a => a.look!) }
}
