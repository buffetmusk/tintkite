import { cache } from 'fabric'
import '@fontsource-variable/inter'; import '@fontsource-variable/dm-sans'; import '@fontsource-variable/figtree'; import '@fontsource-variable/lexend'
import '@fontsource-variable/manrope'; import '@fontsource-variable/montserrat'; import '@fontsource-variable/nunito'; import '@fontsource-variable/open-sans'
import '@fontsource-variable/outfit'; import '@fontsource-variable/plus-jakarta-sans'; import '@fontsource/poppins'; import '@fontsource-variable/public-sans'
import '@fontsource-variable/raleway'; import '@fontsource-variable/rubik'; import '@fontsource-variable/sora'; import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/urbanist'; import '@fontsource-variable/work-sans'; import '@fontsource-variable/bricolage-grotesque'; import '@fontsource/abril-fatface'
import '@fontsource/alfa-slab-one'; import '@fontsource/anton'; import '@fontsource-variable/archivo'; import '@fontsource/archivo-black'
import '@fontsource/bebas-neue'; import '@fontsource/bungee'; import '@fontsource-variable/league-spartan'; import '@fontsource/lobster'
import '@fontsource-variable/oswald'; import '@fontsource/righteous'; import '@fontsource-variable/roboto-condensed'; import '@fontsource/shrikhand'
import '@fontsource-variable/syne'; import '@fontsource-variable/unbounded'; import '@fontsource-variable/bodoni-moda'; import '@fontsource-variable/cinzel'
import '@fontsource-variable/cormorant'; import '@fontsource-variable/crimson-pro'; import '@fontsource/dm-serif-display'; import '@fontsource-variable/eb-garamond'
import '@fontsource-variable/fraunces'; import '@fontsource/instrument-serif'; import '@fontsource-variable/libre-baskerville'; import '@fontsource-variable/lora'
import '@fontsource-variable/merriweather'; import '@fontsource-variable/newsreader'; import '@fontsource-variable/playfair-display'; import '@fontsource-variable/roboto-slab'
import '@fontsource/amatic-sc'; import '@fontsource-variable/caveat'; import '@fontsource-variable/dancing-script'; import '@fontsource/great-vibes'
import '@fontsource/indie-flower'; import '@fontsource/kalam'; import '@fontsource/pacifico'; import '@fontsource/permanent-marker'
import '@fontsource/sacramento'; import '@fontsource/satisfy'; import '@fontsource/shadows-into-light'; import '@fontsource-variable/jetbrains-mono'
import '@fontsource/press-start-2p'; import '@fontsource/space-mono'; import '@fontsource/special-elite'; import '@fontsource/vt323'
import '@fontsource-variable/noto-sans-devanagari'; import '@fontsource-variable/baloo-2'; import '@fontsource/poppins/700.css'; import '@fontsource/kalam/700.css'
import '@fontsource/amatic-sc/700.css'; import '@fontsource/space-mono/700.css'
import { kv } from './db'
/** Every font here is free for any use and ships with the app. */
export const GROUPS: Record<string, string[]> = {
  Clean: ['Inter Variable', 'DM Sans Variable', 'Figtree Variable', 'Lexend Variable', 'Manrope Variable', 'Montserrat Variable', 'Nunito Variable', 'Open Sans Variable', 'Outfit Variable', 'Plus Jakarta Sans Variable', 'Poppins', 'Public Sans Variable', 'Raleway Variable', 'Rubik Variable', 'Sora Variable', 'Space Grotesk Variable', 'Urbanist Variable', 'Work Sans Variable'],
  Bold: ['Bricolage Grotesque Variable', 'Abril Fatface', 'Alfa Slab One', 'Anton', 'Archivo Variable', 'Archivo Black', 'Bebas Neue', 'Bungee', 'League Spartan Variable', 'Lobster', 'Oswald Variable', 'Righteous', 'Roboto Condensed Variable', 'Shrikhand', 'Syne Variable', 'Unbounded Variable'],
  Classic: ['Bodoni Moda Variable', 'Cinzel Variable', 'Cormorant Variable', 'Crimson Pro Variable', 'DM Serif Display', 'EB Garamond Variable', 'Fraunces Variable', 'Instrument Serif', 'Libre Baskerville Variable', 'Lora Variable', 'Merriweather Variable', 'Newsreader Variable', 'Playfair Display Variable', 'Roboto Slab Variable'],
  Handwritten: ['Amatic SC', 'Caveat Variable', 'Dancing Script Variable', 'Great Vibes', 'Indie Flower', 'Kalam', 'Pacifico', 'Permanent Marker', 'Sacramento', 'Satisfy', 'Shadows Into Light'],
  Typewriter: ['JetBrains Mono Variable', 'Press Start 2P', 'Space Mono', 'Special Elite', 'VT323'],
  Hindi: ['Noto Sans Devanagari Variable', 'Baloo 2 Variable'],
}
export const FONTS = Object.values(GROUPS).flat()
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
