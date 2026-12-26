import { FabricImage, loadSVGFromString, util, type FabricObject } from 'fabric'
import type { Doc, Obj, Page } from './types'
import { uid } from './types'
import { assetUrl, dehydrate, putAsset, shrink } from './db'
import { newPage, thumb } from './engine'
import { unpackDoc } from './export'
import { importVideo, isVideo } from './video'
/** Everything Tintkite can open from the person's own device. Starts with a dot so Android offers every file. */
export const OPENS = '.tintkite,.canwow,.daub,.pdf,.svg,.png,.jpg,.jpeg,.webp,.gif,.avif,.bmp,.mp4,.mov,.webm,.mkv,.m4v,image/*,video/*,application/pdf,application/json'
const MAX_PAGES = 100
const title = (f: File) => f.name.replace(/\.[^.]+$/, '').trim() || 'Untitled'
const plain = (o: FabricObject, more: Obj = {}) => JSON.parse(dehydrate(JSON.stringify({ ...o.toObject(), id: uid(), ...more }))) as Obj
async function finish(name: string, w: number, h: number, dpi: number, pages: Page[]): Promise<Doc> { return { id: uid(), name, w, h, dpi, pages, updated: Date.now(), thumb: await thumb(pages[0], w, h) } }
async function picture(b: Blob, name: string, max: number) { const im = await FabricImage.fromURL(await assetUrl(await putAsset(await shrink(b, max)))); im.set({ name, left: 0, top: 0 } as any); return im }

/** Turn a file into a design. Photos open at their own size; PDF pages become pictures to design on top of. */
export async function openFile(f: File, tick: (s: string) => void = () => {}): Promise<Doc> {
  const x = f.name.split('.').pop()!.toLowerCase(), t = f.type
  if (x === 'tintkite' || x === 'canwow' || x === 'daub' || x === 'json') return unpackDoc(f)
  if (x === 'pdf' || t === 'application/pdf') return openPdf(f, tick)
  if (x === 'svg' || t === 'image/svg+xml') return openSvg(f)
  if (isVideo(f)) {
    const { clip, poster } = await importVideo(f), im = await FabricImage.fromURL(await assetUrl(poster)); im.set({ name: 'Video', left: 0, top: 0 } as any)
    return finish(title(f), clip.w, clip.h, 96, [{ ...newPage({ objects: [plain(im, { clip })], background: '#000000' }), seconds: clip.end - clip.start }])
  }
  if (t.startsWith('image/') || /^(png|jpe?g|webp|gif|avif|bmp|hei[cf]|tiff?)$/.test(x)) {
    let im: FabricImage; try { im = await picture(f, 'Photo', 4096) } catch { throw new Error(/^(hei[cf]|tiff?)$/.test(x) ? 'Save this photo as JPG or PNG first.' : 'This picture could not be read.') }
    return finish(title(f), im.width, im.height, 96, [newPage({ objects: [plain(im)], background: '#ffffff' })])
  }
  throw new Error('Tintkite opens photos, videos, SVG, PDF and Tintkite files.')
}
async function openSvg(f: File) {
  const r = await loadSVGFromString(await f.text()).catch(() => null), objs = (r?.objects.filter(Boolean) ?? []) as FabricObject[]; if (!r || !objs.length) throw new Error('This SVG has nothing to draw.')
  const g = util.groupSVGElements(objs, r.options), b = g.getBoundingRect(), W = Number(r.options.width) || b.left + b.width, H = Number(r.options.height) || b.top + b.height
  // Icons are often 24 px wide. Give them a page large enough to work on.
  const k = Math.min(8000 / Math.max(W, H), Math.max(1, 1000 / Math.max(W, H))); g.set({ left: g.left * k, top: g.top * k, scaleX: g.scaleX * k, scaleY: g.scaleY * k })
  return finish(title(f), Math.round(W * k), Math.round(H * k), 96, [newPage({ objects: [plain(g, { name: 'Graphic' })], background: '#ffffff' })])
}
async function loadPdf(f: File) {
  const lib = await import('pdfjs-dist'), base = new URL('./pdf/', document.baseURI).href
  lib.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  return lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/', iccUrl: base + 'iccs/' })
}
async function openPdf(f: File, tick: (s: string) => void) {
  const task = await loadPdf(f)
  try {
    const pdf = await task.promise.catch((e: any) => { throw new Error(e?.name === 'PasswordException' ? 'This PDF has a password. Save a copy without one first.' : 'This PDF could not be read.') })
    if (pdf.numPages > MAX_PAGES) throw new Error(`This PDF has ${pdf.numPages} pages. Tintkite opens up to ${MAX_PAGES}.`)
    const one = (await pdf.getPage(1)).getViewport({ scale: 1 }), k = Math.min(300 / 72, 2600 / Math.max(one.width, one.height)), W = Math.round(one.width * k), H = Math.round(one.height * k), pages: Page[] = []
    for (let i = 1; i <= pdf.numPages; i++) {
      tick(`Opening page ${i} of ${pdf.numPages}`)
      const p = await pdf.getPage(i), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: Math.min(W / v0.width, H / v0.height) }), c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height)
      await p.render({ canvas: c, viewport: v }).promise
      const im = await picture(await new Promise<Blob>((r, x) => c.toBlob(b => (b ? r(b) : x(new Error('This PDF could not be read.'))), 'image/png')), `Page ${i}`, 4096); im.set({ left: (W - im.width) / 2, top: (H - im.height) / 2 })
      // Locked, so new text and drawings go on top without the page itself sliding about.
      pages.push(newPage({ objects: [plain(im, { locked: true })], background: '#ffffff' })); p.cleanup()
    }
    return finish(title(f), W, H, 72 * k, pages)
  } finally { await task.destroy() }
}
/** The words of a PDF and pictures of its first pages, for the assistant. */
export async function readPdf(f: File, show: number) {
  const task = await loadPdf(f)
  try {
    const d = await task.promise.catch((e: any) => { throw new Error(e?.name === 'PasswordException' ? `${f.name} has a password.` : `${f.name} could not be read.`) }), text: string[] = [], pages: Blob[] = []
    for (let i = 1; i <= Math.min(d.numPages, 40); i++) {
      const p = await d.getPage(i); text.push((await p.getTextContent()).items.map((x: any) => (x.str ?? '') + (x.hasEOL ? '\n' : ' ')).join(''))
      if (i <= show) { const v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 1400 / Math.max(v0.width, v0.height) }), c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height); await p.render({ canvas: c, viewport: v }).promise; pages.push(await new Promise<Blob>(r => c.toBlob(b => r(b!), 'image/png'))) } p.cleanup()
    }
    return { text: text.join('\n\n').trim(), pages, total: d.numPages }
  } finally { await task.destroy() }
}
