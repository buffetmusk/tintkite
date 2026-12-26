import type { Clip, Doc, Obj, Page } from './types'
import { mix } from './video'
import { buildStatic, isText, motionPlayer } from './engine'
import { assetIdsIn, getAsset, putAsset, toDataUrl } from './db'
import { toHex } from './layout'
import { uid } from './types'
import { android } from './platform'
export type Kind = 'png' | 'jpg' | 'webp' | 'pdf' | 'svg' | 'pptx' | 'mp4' | 'gif' | 'tintkite'
export interface Opts { scale: number; transparent: boolean; bleed: boolean; quality: number; pages: number[] }
const clean = (s: string) => s.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'design'
/** Android's share sheet often has no "save", so the file is kept in Documents as well. Returns where it went, if there is something to say. */
export async function deliver(b: Blob, name: string): Promise<string | void> {
  if (android) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    // Written in pieces: a video sent across in one go can run a phone out of memory. Three bytes make four letters, so each piece stands alone.
    const STEP = 3 * 2 ** 20, piece = async (i: number) => (await toDataUrl(b.slice(i, i + STEP))).split(',')[1] ?? ''
    const { uri } = await Filesystem.writeFile({ path: name, data: await piece(0), directory: Directory.Cache }); for (let i = STEP; i < b.size; i += STEP) await Filesystem.appendFile({ path: name, data: await piece(i), directory: Directory.Cache })
    await Filesystem.mkdir({ path: 'Tintkite', directory: Directory.Documents, recursive: true }).catch(() => {})
    const kept = await Filesystem.copy({ from: name, directory: Directory.Cache, to: 'Tintkite/' + name, toDirectory: Directory.Documents }).then(() => true, () => false)
    await Share.share({ title: name, files: [uri] }).catch(e => { if (!/cancel/i.test(String(e?.message))) throw e }); return kept ? 'Saved in Documents, Tintkite' : undefined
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
  if (kind === 'tintkite') return deliver(await packDoc(d), name + '.tintkite')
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
  const fps = kind === 'gif' ? 12 : 30, s = Math.min(1, (kind === 'gif' ? 540 : 1920) / Math.max(d.w, d.h)), count = (p: Page) => Math.max(1, Math.round(p.seconds * fps)), total = pages.reduce((n, p) => n + count(p), 0); let n = 0
  const even = (v: number) => Math.max(2, Math.round((v * s) / 2) * 2), W = even(d.w), H = even(d.h), stage = document.createElement('canvas'); stage.width = W; stage.height = H; const g = stage.getContext('2d', { willReadFrequently: kind === 'gif' })!
  const frames = async (each: (n: number) => Promise<void> | void) => { for (const p of pages) { const times = Array.from({ length: count(p) }, (_, i) => i / fps), m = await motionPlayer(p, d.w, d.h, s, times); try { for (const t of times) { await m.draw(t); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(m.canvas.getElement(), 0, 0, W, H); await each(n++); if (n % 8 === 0) { tick(n / total); await new Promise(r => setTimeout(r)) } } } finally { await m.close() } } }
  if (kind === 'gif') {
    const { GIFEncoder, quantize, applyPalette } = await import('gifenc' as any), e = GIFEncoder()
    await frames(() => { const px = g.getImageData(0, 0, W, H).data, pal = quantize(px, 256); e.writeFrame(applyPalette(px, pal), W, H, { palette: pal, delay: 1000 / fps }) }); e.finish(); return deliver(new Blob([e.bytes()], { type: 'image/gif' }), name + '.gif')
  }
  if (!('VideoEncoder' in window)) throw new Error('Video needs a newer system version')
  const m = await import('mediabunny'), bitrate = 9e6, codec = await m.getFirstEncodableVideoCodec(['avc', 'vp9'], { width: W, height: H, bitrate, frameRate: fps }); if (!codec) throw new Error('This device cannot encode video')
  let at = 0; const parts = pages.flatMap(p => { const from = at; at += count(p) / fps; return clipsIn(p).map(clip => ({ clip, at: from, seconds: count(p) / fps })) }), sound = await mix(parts, total / fps, d.music)
  const out = new m.Output({ format: new m.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new m.BufferTarget() }), film = new m.CanvasSource(stage, { codec, bitrate, keyFrameInterval: 2 }); out.addVideoTrack(film, { frameRate: fps })
  const voice = sound && (await m.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: sound.sampleRate, bitrate: 192e3 })); if (sound && !voice) throw new Error('This device cannot save sound in a video')
  const track = voice ? new m.AudioBufferSource({ codec: voice, bitrate: 192e3 }) : null; if (track) out.addAudioTrack(track)
  try { await out.start(); if (track) { await track.add(sound!); track.close() } await frames(i => film.add(i / fps, 1 / fps)); film.close(); await out.finalize() } catch (e) { await out.cancel().catch(() => {}); throw e }
  return deliver(new Blob([out.target.buffer!], { type: 'video/mp4' }), name + '.mp4')
}
/** Every video on a stored page, including those inside groups. */
function clipsIn(p: Page): Clip[] { const walk = (l: Obj[]): Clip[] => l.flatMap(o => [...(o.clip ? [o.clip as Clip] : []), ...walk(o.objects ?? [])]); return walk(JSON.parse(p.json).objects) }
export async function packDoc(d: Doc) {
  const assets: Record<string, string> = {}; let size = 0; for (const id of assetIdsIn(JSON.stringify([d.pages, d.music ?? null]))) { const b = await getAsset(id); if (!b) continue; if ((size += b.size) > 300e6) throw new Error('This design has too much video for one backup file'); assets[id] = await toDataUrl(b) }
  return new Blob([JSON.stringify({ tintkite: 1, doc: d, assets })], { type: 'application/json' })
}
export async function unpackDoc(f: Blob): Promise<Doc> {
  let x: any; try { x = JSON.parse(await f.text()) } catch { throw new Error('This is not a Tintkite file') }
  if ((x?.tintkite ?? x?.canwow ?? x?.daub) !== 1 || !Array.isArray(x.doc?.pages) || !x.doc.pages.length) throw new Error('This is not a Tintkite file')
  let body = JSON.stringify({ pages: x.doc.pages, music: x.doc.music })
  for (const [id, u] of Object.entries(x.assets ?? {})) { if (!/^[a-z0-9]+$/.test(id) || !/^data:(image|video|audio)\//.test(String(u))) continue; const n = await putAsset(await (await fetch(u as string)).blob()); body = body.replaceAll('asset:' + id, 'asset:' + n) }
  return { ...x.doc, id: uid(), updated: Date.now(), ...JSON.parse(body) }
}
