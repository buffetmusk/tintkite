import { cache } from 'fabric'
import '@fontsource-variable/inter'; import '@fontsource-variable/fraunces'; import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/archivo'; import '@fontsource-variable/bricolage-grotesque'; import '@fontsource-variable/playfair-display'
import '@fontsource-variable/caveat'; import '@fontsource-variable/syne'; import '@fontsource-variable/lora'
import '@fontsource-variable/jetbrains-mono'; import '@fontsource-variable/outfit'
import '@fontsource/dm-serif-display'; import '@fontsource/bebas-neue'; import '@fontsource/pacifico'
import { kv } from './db'
export const FONTS = ['Inter Variable', 'Bricolage Grotesque Variable', 'Archivo Variable', 'Outfit Variable', 'Space Grotesk Variable', 'Syne Variable', 'Bebas Neue',
  'Fraunces Variable', 'Playfair Display Variable', 'DM Serif Display', 'Lora Variable', 'Caveat Variable', 'Pacifico', 'JetBrains Mono Variable']
export const custom: string[] = []
export const label = (f: string) => f.replace(' Variable', '')
export async function addFont(name: string, data: ArrayBuffer, save = true) {
  const f = new FontFace(name, data); await f.load(); document.fonts.add(f); ready.delete(name)
  if (!custom.includes(name)) custom.push(name)
  if (save) { const all = await kv.get<Record<string, ArrayBuffer>>('fonts', {}); all[name] = data; await kv.set('fonts', all) }
}
export async function restoreFonts() { for (const [n, d] of Object.entries(await kv.get<Record<string, ArrayBuffer>>('fonts', {}))) await addFont(n, d, false).catch(() => {}) }
const ready = new Map<string, Promise<void>>()
/** Fabric measures text once, so the faces a page uses must be loaded before it is built. Callers share one promise per font. */
export async function ensureFonts(json: string) {
  await Promise.all([...new Set([...json.matchAll(/"fontFamily":"([^"]+)"/g)].map(m => m[1]))].map(f => {
    let p = ready.get(f)
    if (!p) { p = Promise.all([400, 700].flatMap(w => ['', 'italic '].map(s => document.fonts.load(`${s}${w} 32px "${f}"`, 'Aa—é').catch(() => {})))).then(() => cache.clearFontCache(f)); ready.set(f, p) }
    return p
  }))
}
