import { openDB } from 'idb'
import type { Brand, Doc } from './types'
import { uid } from './types'
// Named after the app's first name. Renaming it would hide everyone's saved designs.
const db = openDB('canwow', 1, { upgrade(d) {
  d.createObjectStore('docs', { keyPath: 'id' }); d.createObjectStore('assets'); d.createObjectStore('kv')
  d.createObjectStore('versions', { keyPath: 'id' }).createIndex('doc', 'doc')
} })
navigator.storage?.persist?.()
export const listDocs = async (): Promise<Doc[]> => (await (await db).getAll('docs')).sort((a, b) => b.updated - a.updated)
export const getDoc = async (id: string): Promise<Doc | undefined> => (await db).get('docs', id)
export const putDoc = async (d: Doc) => { await (await db).put('docs', d) }
export const dropDoc = async (id: string) => { const d = await db; await d.delete('docs', id); for (const k of await d.getAllKeysFromIndex('versions', 'doc', id)) await d.delete('versions', k) }

export interface Version { id: string; doc: string; at: number; data: Doc }
export const versions = async (doc: string): Promise<Version[]> => (await (await db).getAllFromIndex('versions', 'doc', doc)).sort((a, b) => b.at - a.at)
export async function addVersion(data: Doc) {
  const all = await versions(data.id), sig = (d: Doc) => d.w + 'x' + d.h + d.pages.map(p => p.json).join() + JSON.stringify(d.music ?? null)
  if (all[0] && sig(all[0].data) === sig(data)) return
  const d = await db; await d.put('versions', { id: uid(), doc: data.id, at: Date.now(), data })
  for (const v of all.slice(29)) await d.delete('versions', v.id)
}
export const kv = { get: async <T>(k: string, f: T): Promise<T> => (await (await db).get('kv', k)) ?? f, set: async (k: string, v: any) => { await (await db).put('kv', v, k) } }
export const DEFAULT_BRAND: Brand = { colors: ['#12241D', '#0B6B4F', '#F2B544', '#F4F6F4'], heading: 'Bricolage Grotesque Variable', body: 'Inter Variable', logos: [] }

/* Images live once in the asset store. Pages refer to them as asset:<id>, so undo history stays small. */
const urls = new Map<string, string>(), ids = new Map<string, string>()
export async function putAsset(b: Blob, id = uid()) { await (await db).put('assets', b, id); return id }
export const getAsset = async (id: string): Promise<Blob | undefined> => (await db).get('assets', id)
export async function assetUrl(id: string) {
  let u = urls.get(id)
  if (!u) { const b = await getAsset(id); if (!b) return PIXEL; u = URL.createObjectURL(b); urls.set(id, u); ids.set(u, id) }
  return u
}
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
export const assetIdsIn = (s: string) => [...new Set([...s.matchAll(/asset:([a-z0-9]+)/g)].map(m => m[1]))]
/** asset:<id> to blob URL, before Fabric loads a page */
export async function hydrate(json: string) { for (const id of assetIdsIn(json)) json = json.replaceAll('asset:' + id, await assetUrl(id)); return json }
/** blob URL back to asset:<id>, before a page is stored */
export const dehydrate = (json: string) => json.replace(/blob:[^"\\]+/g, u => (ids.has(u) ? 'asset:' + ids.get(u) : u))
export const toDataUrl = (b: Blob) => new Promise<string>((r, x) => { const f = new FileReader(); f.onload = () => r(f.result as string); f.onerror = x; f.readAsDataURL(b) })
/** Cap very large photos: the GPU filter limit is 4096 px a side. */
export async function shrink(b: Blob, max = 3600): Promise<Blob> {
  if (b.type === 'image/svg+xml') return b
  const im = await createImageBitmap(b), k = max / Math.max(im.width, im.height)
  if (k >= 1 && /png|jpeg|webp/.test(b.type)) return b
  const c = document.createElement('canvas'); c.width = im.width * Math.min(1, k); c.height = im.height * Math.min(1, k)
  c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height)
  return new Promise(r => c.toBlob(x => r(x!), b.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92))
}
/** Pictures and videos no design uses any more are cleared when the app starts, before anything is open. */
export async function sweep() {
  // Another open window may still hold pictures it can undo back to, so only clear when this is the only one.
  if (!navigator.locks) return
  await navigator.locks.request('tintkite', { ifAvailable: true }, l => (l ? clear() : undefined))
  navigator.locks.request('tintkite', { mode: 'shared' }, () => new Promise(() => {}))
}
async function clear() {
  const d = await db, used = new Set([...assetIdsIn(JSON.stringify([await d.getAll('docs'), await d.getAll('versions')])), ...(await kv.get('brand', DEFAULT_BRAND)).logos])
  for (const k of await d.getAllKeys('assets')) if (!used.has(String(k))) await d.delete('assets', k)
  for (const k of await d.getAllKeys('kv')) if (String(k).startsWith('said:') && !used.has(String(k).slice(5))) await d.delete('kv', k)
}
