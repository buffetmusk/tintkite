import type { Doc, Page } from './types'
import { buildStatic, isText, motionPlayer } from './engine'
import { assetIdsIn, getAsset, putAsset, toDataUrl } from './db'
import { toHex } from './layout'
import { uid } from './types'
import { android } from './platform'
export type Kind = 'png' | 'jpg' | 'webp' | 'pdf' | 'svg' | 'pptx' | 'mp4' | 'gif' | 'canwow'
export interface Opts { scale: number; transparent: boolean; bleed: boolean; quality: number; pages: number[] }
const clean = (s: string) => s.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'design'
/** Android's share sheet often has no "save", so the file is kept in Documents as well. Returns where it went, if there is something to say. */
export async function deliver(b: Blob, name: string): Promise<string | void> {
  if (android) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    const data = (await toDataUrl(b)).split(',')[1], { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache })
    const kept = await Filesystem.writeFile({ path: 'Canwow/' + name, data, directory: Directory.Documents, recursive: true }).then(() => true, () => false)
    await Share.share({ title: name, files: [uri] }).catch(e => { if (!/cancel/i.test(String(e?.message))) throw e }); return kept ? 'Saved in Documents, Canwow' : undefined
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
/** Canvas has a hard size limit on phones, so very large exports are capped instead of coming out blank. */
const safe = (w: number, h: number, s: number) => Math.min(s, Math.sqrt(66e6 / (w * h)), 14000 / Math.max(w, h))
async function raster(p: Page, d: Doc, s: number, type: string, q: number, transparent = false) {
  const c = await buildStatic(p, d.w, d.h, safe(d.w, d.h, s)); if (transparent) { c.backgroundColor = ''; c.renderAll() }
  const b = await new Promise<Blob | null>(r => c.getElement().toBlob(r, type, q)); c.dispose(); if (!b) throw new Error('The image is too large to export'); return b
}
async function many(files: [string, Blob][], name: string) {
  if (files.length === 1) return deliver(files[0][1], files[0][0])
  const Z = (await import('jszip')).default, z = new Z(); files.forEach(([n, b]) => z.file(n, b)); return deliver(await z.generateAsync({ type: 'blob' }), name + '.zip')
}
export async function exportDoc(d: Doc, kind: Kind, o: Opts, tick: (n: number) => void) {
  const pages = o.pages.map(i => d.pages[i]), name = clean(d.name), nm = (i: number, x: string) => pages.length > 1 ? `${name} ${i + 1}.${x}` : `${name}.${x}`
  if (kind === 'canwow') return deliver(await packDoc(d), name + '.canwow')
  if (kind === 'png' || kind === 'jpg' || kind === 'webp') {
    const out: [string, Blob][] = []; for (const [i, p] of pages.entries()) { out.push([nm(i, kind), await raster(p, d, o.scale, kind === 'jpg' ? 'image/jpeg' : 'image/' + kind, o.quality, o.transparent && kind !== 'jpg')]); tick((i + 1) / pages.length) } return many(out, name)
  }
  if (kind === 'svg') {
    const out: [string, Blob][] = []
    for (const [i, p] of pages.entries()) { const c = await buildStatic(p, d.w, d.h); if (o.transparent) c.backgroundColor = ''; let s = c.toSVG(); c.dispose(); for (const u of new Set(s.match(/blob:[^"]+/g) ?? [])) s = s.replaceAll(u, await toDataUrl(await (await fetch(u)).blob())); out.push([nm(i, 'svg'), new Blob([s], { type: 'image/svg+xml' })]); tick((i + 1) / pages.length) } return many(out, name)
  }
  if (kind === 'pdf') {
    const { jsPDF } = await import('jspdf'), k = 72 / d.dpi, w = d.w * k, h = d.h * k, b = o.bleed ? 8.504 : 0, m = o.bleed ? 24 : 0, PW = w + (b + m) * 2, PH = h + (b + m) * 2 // 3 mm bleed
    const pdf = new jsPDF({ unit: 'pt', format: [PW, PH], orientation: PW > PH ? 'l' : 'p', compress: true })
    for (const [i, p] of pages.entries()) {
      if (i) pdf.addPage([PW, PH], PW > PH ? 'l' : 'p')
      const img = new Uint8Array(await (await raster(p, d, Math.max(1, Math.min(4, 2400 / Math.max(d.w, d.h))), 'image/jpeg', 0.94)).arrayBuffer()); pdf.addImage(img, 'JPEG', m, m, w + 2 * b, h + 2 * b)
      if (o.bleed) { pdf.setLineWidth(0.4); const x = [m + b, m + b + w], y = [m + b, m + b + h]; for (const X of x) { pdf.line(X, 0, X, m - 6); pdf.line(X, PH, X, PH - m + 6) } for (const Y of y) { pdf.line(0, Y, m - 6, Y); pdf.line(PW, Y, PW - m + 6, Y) } }
      tick((i + 1) / pages.length)
    }
    return deliver(pdf.output('blob'), name + '.pdf')
  }
  if (kind === 'pptx') {
    const P = (await import('pptxgenjs')).default, x = new P(), IN = 13.333 / d.w, pt = IN * 72; x.defineLayout({ name: 'D', width: 13.333, height: d.h * IN }); x.layout = 'D'
    for (const [i, p] of pages.entries()) {
      const s = x.addSlide(), c = await buildStatic(p, d.w, d.h), bg = c.backgroundColor
      if (typeof bg === 'string') s.background = { color: toHex(bg).slice(1) || 'FFFFFF' }
      else { const objs = c.getObjects(); objs.forEach(q => (q.visible = false)); c.renderAll(); s.background = { data: c.toDataURL({ format: 'png', multiplier: 1 }) }; objs.forEach((q, n) => (q.visible = JSON.parse(p.json).objects[n].visible !== false)) }
      for (const q of c.getObjects() as any[]) {
        if (!q.visible) continue
        // Plain text stays editable in PowerPoint; anything styled beyond that goes in as a picture.
        if (isText(q) && !q.path && !q.shadow && !q.stroke && toHex(q.fill)) { const f = q.getCenterPoint(), W = q.getScaledWidth(), H = q.getScaledHeight(); s.addText(q.text, { x: (f.x - W / 2) * IN, y: (f.y - H / 2) * IN, w: W * IN, h: H * IN, rotate: ((q.angle % 360) + 360) % 360, fontSize: q.fontSize * q.scaleY * pt, fontFace: q.fontFamily.replace(' Variable', ''), color: toHex(q.fill).slice(1), bold: Number(q.fontWeight) >= 600 || q.fontWeight === 'bold', italic: q.fontStyle === 'italic', align: q.textAlign.startsWith('justify') ? 'justify' : q.textAlign as any, valign: 'top', margin: 0, transparency: (1 - q.opacity) * 100, lineSpacingMultiple: q.lineHeight * 0.95 }) }
        else { const r = q.getBoundingRect(); s.addImage({ data: q.toDataURL({ format: 'png', multiplier: Math.min(2, 2000 / Math.max(r.width, r.height)) }), x: r.left * IN, y: r.top * IN, w: r.width * IN, h: r.height * IN }) }
      }
      c.dispose(); tick((i + 1) / pages.length)
    }
    return deliver((await x.write({ outputType: 'blob' })) as Blob, name + '.pptx')
  }
  const fps = kind === 'gif' ? 12 : 30, s = Math.min(1, (kind === 'gif' ? 540 : 1920) / Math.max(d.w, d.h)), total = pages.reduce((n, p) => n + Math.round(p.seconds * fps), 0); let n = 0
  const even = (v: number) => Math.max(2, Math.round((v * s) / 2) * 2), W = even(d.w), H = even(d.h), stage = document.createElement('canvas'); stage.width = W; stage.height = H; const g = stage.getContext('2d', { willReadFrequently: kind === 'gif' })!
  const frames = async (each: (n: number) => Promise<void> | void) => { for (const p of pages) { const m = await motionPlayer(p, d.w, d.h, s); for (let i = 0; i < Math.round(p.seconds * fps); i++) { m.draw(i / fps); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(m.canvas.getElement(), 0, 0, W, H); await each(n++); if (n % 8 === 0) { tick(n / total); await new Promise(r => setTimeout(r)) } } m.canvas.dispose() } }
  if (kind === 'gif') {
    const { GIFEncoder, quantize, applyPalette } = await import('gifenc' as any), e = GIFEncoder()
    await frames(() => { const px = g.getImageData(0, 0, W, H).data, pal = quantize(px, 256); e.writeFrame(applyPalette(px, pal), W, H, { palette: pal, delay: 1000 / fps }) }); e.finish(); return deliver(new Blob([e.bytes()], { type: 'image/gif' }), name + '.gif')
  }
  if (!('VideoEncoder' in window)) throw new Error('Video needs a newer system version')
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer'), base = { width: W, height: H, bitrate: 9e6, framerate: fps }
  let pick: any; for (const [codec, mux] of [['avc1.640033', 'avc'], ['avc1.42003e', 'avc'], ['vp09.00.41.08', 'vp9']] as const) if ((await VideoEncoder.isConfigSupported({ ...base, codec }).catch(() => null))?.supported) { pick = { codec, mux }; break }
  if (!pick) throw new Error('This device cannot encode video')
  const mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: pick.mux, width: W, height: H, frameRate: fps }, fastStart: 'in-memory' }); let bad: any
  const enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: e => { bad = e } }); enc.configure({ ...base, codec: pick.codec })
  await frames(async i => { if (bad) throw bad; const f = new VideoFrame(stage, { timestamp: (i * 1e6) / fps, duration: 1e6 / fps }); enc.encode(f, { keyFrame: i % 60 === 0 }); f.close(); while (enc.encodeQueueSize > 12) await new Promise(r => setTimeout(r, 4)) })
  await enc.flush(); if (bad) throw bad; enc.close(); mux.finalize(); return deliver(new Blob([mux.target.buffer], { type: 'video/mp4' }), name + '.mp4')
}
export async function packDoc(d: Doc) {
  const assets: Record<string, string> = {}; for (const id of assetIdsIn(JSON.stringify(d.pages))) { const b = await getAsset(id); if (b) assets[id] = await toDataUrl(b) }
  return new Blob([JSON.stringify({ canwow: 1, doc: d, assets })], { type: 'application/json' })
}
export async function unpackDoc(f: Blob): Promise<Doc> {
  let x: any; try { x = JSON.parse(await f.text()) } catch { throw new Error('This is not a Canwow file') }
  if ((x?.canwow ?? x?.daub) !== 1 || !Array.isArray(x.doc?.pages) || !x.doc.pages.length) throw new Error('This is not a Canwow file')
  let pages = JSON.stringify(x.doc.pages)
  for (const [id, u] of Object.entries(x.assets ?? {})) { if (!/^[a-z0-9]+$/.test(id) || !String(u).startsWith('data:image/')) continue; const n = await putAsset(await (await fetch(u as string)).blob()); pages = pages.replaceAll('asset:' + id, 'asset:' + n) }
  return { ...x.doc, id: uid(), updated: Date.now(), pages: JSON.parse(pages) }
}
