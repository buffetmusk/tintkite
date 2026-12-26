import { ActiveSelection, Canvas, Circle, FabricImage, FabricObject, FabricText, Gradient, Group, IText, Path, PencilBrush, Point, Rect, Shadow, StaticCanvas, Textbox, config, filters, loadSVGFromString, util } from 'fabric'
import { fromParts, kept, lasts, lines, pauses, snap as quietest, tidy, toSource, type Span } from './cuts'
import type { Caps, Clip, Said, Doc, Music, Obj, Page, PageData, ChartSpec } from './types'
import { uid } from './types'
import { assetUrl, dehydrate, hydrate, putAsset, shrink } from './db'
import { ensureFonts } from './fonts'
import { frames, importMusic, importVideo, isAudio, isVideo, listen, Live, loudness, posterAt } from './video'
import { nudgeStep, refitPage, restack, samePlace, snap, type Box } from './layout'
import type { Area } from './crop'
import { blankPicture, OUTLINES } from './frames'

// Sizes are stored precisely, so a block that fills the page still reaches the edge after resizing.
config.configure({ textureSize: 4096, NUM_FRACTION_DIGITS: 8 })
/* Fabric draws shapes through a cached bitmap, which softens the edges of page-wide blocks and lets the background show.
   Rectangles are cheap to draw directly. See-through ones with an outline still need the cache, or the two overlap. */
const cached = Rect.prototype.shouldCache
Rect.prototype.shouldCache = function () { return this.needsItsOwnCache() || (!!this.stroke && this.strokeWidth > 0 && this.opacity < 1) ? cached.call(this) : (this.ownCaching = false) }
FabricObject.ownDefaults.originX = 'left'; FabricObject.ownDefaults.originY = 'top'
FabricObject.customProperties = ['id', 'name', 'locked', 'anim', 'chart', 'qr', 'curve', 'look', 'clip', 'caps', 'editable']
// While a video plays, the picture holds live frames. What gets saved is always its still.
const srcOf = FabricImage.prototype.getSrc
FabricImage.prototype.getSrc = function (this: any, filtered?: boolean) { return this.clip && !filtered && this._originalElement instanceof HTMLCanvasElement ? this.clip.poster : srcOf.call(this, filtered) }
export function setFrame(o: FO, el: any) { (o as any).setElement(el, { width: o.width, height: o.height }); o.set('dirty', true); o.group?.set('dirty', true) }
const still = (url: string) => new Promise<HTMLImageElement>((r, x) => { const i = new Image(); i.onload = () => r(i); i.onerror = x; i.src = url })
Object.assign(FabricObject.ownDefaults, { cornerColor: '#fff', cornerStrokeColor: '#0B6B4F', borderColor: '#0B6B4F', cornerStyle: 'circle', transparentCorners: false, cornerSize: 11, touchCornerSize: 30, borderScaleFactor: 1.5, padding: 0 })

export type FO = FabricObject & Obj
export const isText = (o?: any): o is Textbox & Obj => o instanceof FabricText
export const isImage = (o?: any): o is FabricImage & Obj => o instanceof FabricImage
const applyLock = (o: FO) => o.set({ lockMovementX: !!o.locked, lockMovementY: !!o.locked, hasControls: !o.locked, editable: !o.locked } as any)

/** Build a page off-screen. Export, thumbnails and motion all go through here, so they always match. */
export async function buildStatic(p: { json: string }, w: number, h: number, scale = 1) {
  const json = await hydrate(p.json); await ensureFonts(json)
  const c = new StaticCanvas(document.createElement('canvas'), { width: Math.round(w * scale), height: Math.round(h * scale), enableRetinaScaling: false, renderOnAddRemove: false })
  await c.loadFromJSON(json); c.setZoom(scale); c.renderAll(); return c
}
export async function thumb(p: { json: string }, w: number, h: number, size = 360) {
  const c = await buildStatic(p, w, h, Math.min(1, size / Math.max(w, h)))
  const url = c.toDataURL({ format: 'jpeg', quality: 0.85, multiplier: 1 }); c.dispose(); return url
}
export const newPage = (d: PageData = { objects: [], background: '#ffffff' }): Page => ({ id: uid(), json: JSON.stringify({ objects: d.objects.map(o => ({ id: uid(), ...o })), background: d.background }), seconds: 4 })

/** What was copied. It outlives the open design, so it can be pasted into another one. `ids` are the originals and every copy made of them. */
let copied: { items: any[]; w: number; h: number; page: string; ids: Set<string> } | null = null

export class Engine {
  canvas!: Canvas; doc: Doc; page = 0; zoom = 1; version = 0; saved = true
  private subs = new Set<() => void>(); private past: string[] = []; private future: string[] = []; private now = ''
  private guides: { x: number | null; y: number | null } = { x: null, y: null }; private timer = 0; private stage!: HTMLElement; private style: Obj | null = null
  private busy: Promise<any> = Promise.resolve(); private ro?: ResizeObserver; private userZoomed = false; private cleanup: (() => void)[] = []
  onSave: (d: Doc) => Promise<void> = async () => {}
  constructor(doc: Doc) { this.doc = doc }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  snapshot = () => this.version
  emit() { this.version++; this.subs.forEach(f => f()) }

  async mount(el: HTMLCanvasElement, stage: HTMLElement) {
    this.stage = stage
    const c = this.canvas = new Canvas(el, { preserveObjectStacking: true, controlsAboveOverlay: true, selectionColor: 'rgba(11,107,79,.08)', selectionBorderColor: '#0B6B4F', stopContextMenu: true, targetFindTolerance: 6 })
    this.setClip()
    c.on('object:moving', e => { this.onMove(e.target as FO, e.e as any); this.emit() })
    c.on('contextmenu', ({ e, target }) => { if (this.drawing || (this.active as any)?.isEditing) return; const t = target as FO | undefined; if (!t) this.select([]); else if (t !== this.active && !this.selection.includes(t)) this.select([t]); this.onMenu?.((e as MouseEvent).clientX, (e as MouseEvent).clientY) })
    c.on('mouse:up', () => { this.guides = { x: null, y: null }; c.requestRenderAll() })
    c.on('after:render', () => this.drawGuides())
    for (const ev of ['selection:created', 'selection:updated', 'selection:cleared', 'object:scaling', 'object:rotating', 'text:editing:entered'] as const) c.on(ev, () => this.emit())
    c.on('mouse:dblclick', e => { const o = e.target as FO; if (o && isImage(o) && !o.locked) { this.select([o]); o.look?.empty ? this.onFill?.() : this.onCrop?.() } })
    c.on('object:modified', e => { const f = this.over, o = e.target as any; this.over = null; if (f && isImage(o)) this.pour(o, f).catch(() => this.commit()); else this.commit() }); c.on('text:editing:exited', () => this.commit()); c.on('text:changed', () => this.emit())
    c.on('path:created', (e: any) => { e.path.set({ id: uid(), name: 'Drawing' }); this.commit() })
    this.ro = new ResizeObserver(() => { c.setDimensions({ width: stage.clientWidth, height: stage.clientHeight }); this.userZoomed ? c.requestRenderAll() : this.fit() }); this.ro.observe(stage)
    this.gestures(); await this.load(0); this.now = this.pack(); this.fit()
  }
  dispose() { this.stop(); this.ro?.disconnect(); this.cleanup.forEach(f => f()); clearTimeout(this.timer); const c = this.canvas; return this.flush().finally(() => c.dispose()) }
  private setClip() { this.canvas.clipPath = new Rect({ left: 0, top: 0, width: this.doc.w, height: this.doc.h, strokeWidth: 0 }) }

  /* ---------- view ---------- */
  fit() {
    const pad = this.stage.clientWidth < 760 ? 20 : 56, W = this.stage.clientWidth, H = this.stage.clientHeight
    if (!W || !H) return
    // On wide screens the dock floats over the stage, so the page is fitted into the space above it.
    const dock = W < 760 ? 0 : 70, z = Math.min((W - pad * 2) / this.doc.w, (H - pad * 2 - dock) / this.doc.h)
    this.userZoomed = false; this.setView(z, (W - this.doc.w * z) / 2, (H - dock - this.doc.h * z) / 2)
  }
  private setView(z: number, x = (this.stage.clientWidth - this.doc.w * z) / 2, y = (this.stage.clientHeight - this.doc.h * z) / 2) { this.zoom = z; this.canvas.setViewportTransform([z, 0, 0, z, x, y]); this.emit() }
  zoomBy(k: number, at?: { x: number; y: number }) {
    const p = at ?? { x: this.stage.clientWidth / 2, y: this.stage.clientHeight / 2 }, z = Math.min(8, Math.max(0.03, this.zoom * k)), v = this.canvas.viewportTransform
    this.userZoomed = true; this.setView(z, p.x - (p.x - v[4]) * (z / this.zoom), p.y - (p.y - v[5]) * (z / this.zoom))
  }
  /** Keep the selected item visible above the phone sheet. */
  reveal() { const o = this.active; if (!o) return; const c = o.getCenterPoint(), v = this.canvas.viewportTransform; this.pan(this.stage.clientWidth / 2 - (c.x * v[0] + v[4]), this.stage.clientHeight * 0.25 - (c.y * v[3] + v[5])) }
  pan(dx: number, dy: number) { const v = this.canvas.viewportTransform; this.userZoomed = true; this.setView(this.zoom, v[4] + dx, v[5] + dy) }
  private gestures() {
    const el = this.stage, on = (t: string, f: any, o: any) => { el.addEventListener(t, f, o); this.cleanup.push(() => el.removeEventListener(t, f, o)) }
    const local = (x: number, y: number) => { const r = el.getBoundingClientRect(); return { x: x - r.left, y: y - r.top } }
    on('wheel', (e: WheelEvent) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) this.zoomBy(Math.exp(-e.deltaY * 0.008), local(e.clientX, e.clientY)); else this.pan(-e.deltaX, -e.deltaY) }, { passive: false })
    let last: { d: number; x: number; y: number } | null = null
    const two = (e: TouchEvent) => { const [a, b] = [e.touches[0], e.touches[1]], p = local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2); return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), ...p } }
    on('touchstart', (e: TouchEvent) => { if (e.touches.length === 2) { e.stopPropagation(); e.preventDefault(); last = two(e) } }, { capture: true, passive: false })
    on('touchmove', (e: TouchEvent) => { if (last && e.touches.length === 2) { e.stopPropagation(); e.preventDefault(); const n = two(e); this.zoomBy(n.d / last.d, n); this.pan(n.x - last.x, n.y - last.y); last = n } }, { capture: true, passive: false })
    on('touchend', (e: TouchEvent) => { if (e.touches.length < 2) last = null }, { capture: true })
  }
  onMenu?: (x: number, y: number) => void
  snapping = localStorage.getItem('snapping') !== 'off'
  setSnapping(on: boolean) { this.snapping = on; localStorage.setItem('snapping', on ? 'on' : 'off'); this.emit() }
  private onMove(o: FO, e: MouseEvent) {
    this.over = null; if (isImage(o) && !o.look?.frame && 'clientX' in e) { const f = this.frameAt(e.clientX, e.clientY); if (f?.look.empty) { this.over = f; this.guides = { x: null, y: null }; return } }
    if (!this.snapping || e?.altKey || e?.metaKey || e?.ctrlKey) { this.guides = { x: null, y: null }; return }
    o.setCoords()
    const b = (x: FabricObject): Box => { const r = x.getBoundingRect(); return { l: r.left, t: r.top, w: r.width, h: r.height } }, mine = new Set(this.selection)
    const r = snap(b(o), [{ l: 0, t: 0, w: this.doc.w, h: this.doc.h }, ...this.canvas.getObjects().filter(x => !mine.has(x as FO) && x.visible).map(b)], 6 / this.zoom)
    o.set({ left: o.left + r.dx, top: o.top + r.dy }); o.setCoords(); this.guides = { x: r.x, y: r.y }
  }
  private drawGuides() {
    if (this.over) { const b = this.over.getBoundingRect(), v = this.canvas.viewportTransform, k = this.canvas.getRetinaScaling(), g = this.canvas.getContext(); g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.strokeStyle = '#0B6B4F'; g.lineWidth = 4; g.strokeRect(b.left * v[0] + v[4], b.top * v[3] + v[5], b.width * v[0], b.height * v[3]); g.restore() }
    const { x, y } = this.guides; if (x === null && y === null) return
    const g = this.canvas.getContext(), v = this.canvas.viewportTransform, k = this.canvas.getRetinaScaling()
    g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.strokeStyle = '#E5573F'; g.lineWidth = 1; g.beginPath()
    if (x !== null) { const X = x * v[0] + v[4]; g.moveTo(X, 0); g.lineTo(X, this.canvas.height) }
    if (y !== null) { const Y = y * v[3] + v[5]; g.moveTo(0, Y); g.lineTo(this.canvas.width, Y) }
    g.stroke(); g.restore()
  }

  /* ---------- pages and history ---------- */
  private toJson() { const { objects, background } = this.canvas.toObject() as any; return dehydrate(JSON.stringify({ objects, background: background ?? '#ffffff' })) }
  private pack() { return JSON.stringify({ page: this.page, w: this.doc.w, h: this.doc.h, dpi: this.doc.dpi, music: this.doc.music, pages: this.doc.pages }) }
  private async load(i: number) {
    this.stop()
    this.page = Math.max(0, Math.min(i, this.doc.pages.length - 1))
    const json = await hydrate(this.doc.pages[this.page].json); await ensureFonts(json)
    this.canvas.discardActiveObject(); await this.canvas.loadFromJSON(json); this.setClip()
    this.canvas.getObjects().forEach(o => applyLock(o as FO)); this.canvas.requestRenderAll(); this.emit()
  }
  private queue<T>(f: () => Promise<T>): Promise<T> { const p = this.busy.then(f, f); this.busy = p.catch(() => {}); return p }
  private hold = false; private before: string | null = null; aiEdits = 0
  /** Many changes, one undo step. */
  async batch<T>(f: () => Promise<T> | T) { this.hold = true; try { return await f() } finally { this.hold = false; this.commit() } }
  /** Remember the page as the person left it, until they keep or reject what the AI did. */
  beginAi() { if (!this.before) { this.commit(); this.before = this.now } }
  endAi() { this.aiEdits = this.before && this.before !== this.now ? this.aiEdits + 1 : this.aiEdits; if (!this.aiEdits) this.before = null; this.emit() }
  keepAi() { this.before = null; this.aiEdits = 0; this.emit() }
  async rejectAi() { const b = this.before; this.keepAi(); if (b) { const d = JSON.parse(b); await this.restore(d, d.page) } }
  picture() { return thumb(this.doc.pages[this.page], this.doc.w, this.doc.h, 1100) }
  commit() {
    if (!this.canvas || this.hold) return
    this.doc.pages = this.doc.pages.map((p, i) => i === this.page ? { ...p, json: this.toJson() } : p); this.record(); this.canvas.requestRenderAll()
  }
  private record() {
    const next = this.pack(); if (next !== this.now) { this.past.push(this.now); if (this.past.length > 80) this.past.shift(); this.future = []; this.now = next; this.touch() } this.emit()
  }
  private touch() { this.saved = false; this.doc.updated = Date.now(); clearTimeout(this.timer); this.timer = window.setTimeout(() => this.flush(), 500) }
  async flush() {
    clearTimeout(this.timer); if (this.saved) return
    this.saved = true; try { this.doc.thumb = await thumb(this.doc.pages[0], this.doc.w, this.doc.h); await this.onSave({ ...this.doc }) } catch (e) { this.saved = false; throw e } finally { this.emit() }
  }
  get canUndo() { return this.past.length > 0 } get canRedo() { return this.future.length > 0 }
  private travel(from: string[], to: string[]) { return this.queue(async () => {
    const s = from.pop(); if (!s) return
    to.push(this.now); this.now = s; const d = JSON.parse(s); this.doc.pages = d.pages; const same = this.doc.w === d.w && this.doc.h === d.h; this.doc.w = d.w; this.doc.h = d.h; this.doc.dpi = d.dpi; this.doc.music = d.music; await this.load(d.page); this.touch(); if (!same || !this.userZoomed) this.fit()
  }) }
  undo() { return this.travel(this.past, this.future) } redo() { return this.travel(this.future, this.past) }
  goto(i: number) { return this.queue(async () => { this.endText(); if (i !== this.page) { await this.load(i); this.now = this.pack() } }) }
  private endText() { const a = this.canvas.getActiveObject(); if (a instanceof IText && a.isEditing) a.exitEditing() }
  setPages(pages: Page[], at = this.page) { return this.queue(async () => { this.endText(); this.doc.pages = pages; await this.load(at); this.record() }) }
  /** Put back pages together with the size they were made for. */
  restore(d: Pick<Doc, 'pages' | 'w' | 'h' | 'dpi' | 'music'>, at = 0) { return this.queue(async () => { this.endText(); this.doc.pages = d.pages; if ('music' in d) this.doc.music = d.music; this.doc.w = d.w; this.doc.h = d.h; this.doc.dpi = d.dpi; await this.load(at); this.record(); this.fit() }) }
  /** Every page, laid out again for another size. */
  refit(w: number, h: number): Page[] { return this.doc.pages.map(p => ({ ...p, json: JSON.stringify(refitPage(JSON.parse(p.json), this.doc.w, this.doc.h, w, h)) })) }
  async resize(w: number, h: number, dpi = this.doc.dpi) { await this.queue(async () => this.endText()); return this.restore({ pages: this.refit(w, h), w, h, dpi }, this.page) }
  /** Trim the page to one item, so a cropped photo exports without a border. */
  fitPage() {
    const o = this.active; if (!o || this.doc.pages.length > 1) return; const id = o.id, b = o.getBoundingRect(), w = Math.max(40, Math.round(b.width)), h = Math.max(40, Math.round(b.height)); this.canvas.discardActiveObject()
    const d = JSON.parse(this.toJson()); d.objects.forEach((x: Obj) => { x.left -= b.left; x.top -= b.top })
    return this.restore({ pages: [{ ...this.doc.pages[0], json: JSON.stringify(d) }], w, h, dpi: this.doc.dpi }).then(() => { const n = this.objects.find(x => x.id === id); if (n) this.select([n]) })
  }
  /** Type an exact size. Pictures and groups keep their proportions, plain shapes stretch. */
  sizeTo(side: 'w' | 'h', n: number, keep: boolean) {
    const o = this.active; if (!o || o.locked) return; const c = o.getCenterPoint(), k = n / (side === 'w' ? o.getScaledWidth() : o.getScaledHeight())
    if (keep || side === 'w') o.scaleX *= k; if (keep || side === 'h') o.scaleY *= k
    o.setPositionByOrigin(c, 'center', 'center'); o.setCoords(); this.commit()
  }
  addPage(p = newPage()) { const a = [...this.doc.pages]; a.splice(this.page + 1, 0, p); return this.setPages(a, this.page + 1) }
  copyPage() { return this.addPage({ ...this.doc.pages[this.page], id: uid() }) }
  dropPage(i = this.page) { return this.doc.pages.length > 1 ? this.setPages(this.doc.pages.filter((_, n) => n !== i), Math.max(0, i - 1)) : this.setPages([newPage()], 0) }
  movePage(i: number, to: number) { if (to < 0 || to >= this.doc.pages.length) return; const a = [...this.doc.pages]; a.splice(to, 0, ...a.splice(i, 1)); return this.setPages(a, to) }
  setSeconds(s: number) { this.doc.pages = this.doc.pages.map((p, i) => i === this.page ? { ...p, seconds: s } : p); this.record() }
  replacePage(d: PageData) { const a = [...this.doc.pages]; a[this.page] = { ...a[this.page], json: JSON.stringify(d) }; return this.setPages(a) }
  get data(): PageData { return JSON.parse(this.doc.pages[this.page].json) }
  rename(n: string) { this.doc.name = n; this.touch(); this.emit() }

  /* ---------- objects ---------- */
  get selection(): FO[] { return (this.canvas?.getActiveObjects() ?? []) as FO[] }
  get active(): FO | undefined { return this.canvas?.getActiveObject() as FO | undefined }
  get objects(): FO[] { return (this.canvas?.getObjects() ?? []) as FO[] }
  select(list: FO[]) { this.canvas.discardActiveObject(); if (list.length === 1) this.canvas.setActiveObject(list[0]); else if (list.length) this.canvas.setActiveObject(new ActiveSelection(list, { canvas: this.canvas })); this.canvas.requestRenderAll(); this.emit() }
  private put(o: FO, center = true) {
    o.set({ id: uid() }); if (center) { const n = this.objects.filter(x => Math.abs(x.getCenterPoint().x - this.doc.w / 2) < 2 && Math.abs(x.getCenterPoint().y - this.doc.h / 2) < 2).length * this.unit * 0.3; o.setPositionByOrigin(new Point(this.doc.w / 2 + n, this.doc.h / 2 + n), 'center', 'center') }
    o.setCoords(); this.canvas.isDrawingMode = false; this.canvas.add(o); this.canvas.setActiveObject(o); this.commit(); return o
  }
  get unit() { return Math.min(this.doc.w, this.doc.h) / 10 }
  async addText(t: string, size: number, o: Obj = {}) {
    await ensureFonts(JSON.stringify({ fontFamily: o.fontFamily ?? 'Inter Variable' }))
    return this.put(new Textbox(t, { width: this.doc.w * 0.7, fontSize: Math.round(this.unit * size), fontFamily: 'Inter Variable', fill: '#12241D', textAlign: 'center', lineHeight: 1.1, ...o }) as any)
  }
  addShape(kind: string, fill: string) {
    const s = this.unit * 3, P = (d: string) => new Path(d, { fill, strokeWidth: 0 }), poly = (n: number, inner = 1) => { const m = inner < 1 ? n * 2 : n; return 'M ' + Array.from({ length: m }, (_, i) => { const a = (i / m) * Math.PI * 2 - Math.PI / 2, r = 50 * (i % 2 && inner < 1 ? inner : 1); return `${50 + r * Math.cos(a)} ${50 + r * Math.sin(a)}` }).join(' L ') + ' Z' }
    const line = (extra: string) => new Path('M 0 50 L 200 50' + extra, { fill: '', stroke: fill, strokeWidth: 5, strokeLineCap: 'round', strokeLineJoin: 'round' })
    const make: Record<string, () => any> = {
      square: () => new Rect({ width: 100, height: 100, fill, strokeWidth: 0 }), rounded: () => new Rect({ width: 100, height: 100, rx: 18, ry: 18, fill, strokeWidth: 0 }), circle: () => new Circle({ radius: 50, fill, strokeWidth: 0 }),
      triangle: () => P(poly(3)), hexagon: () => P(poly(6)), star: () => P(poly(5, 0.42)), burst: () => P(poly(16, 0.8)), arch: () => P('M 0 120 L 0 45 A 45 45 0 0 1 90 45 L 90 120 Z'), half: () => P('M 0 50 A 50 50 0 0 1 100 50 Z'),
      drop: () => P('M 50 0 C 80 35 95 55 95 75 A 45 45 0 0 1 5 75 C 5 55 20 35 50 0 Z'), blob: () => P('M 52 3 C 78 0 99 22 97 49 C 95 78 80 98 52 97 C 24 96 2 82 4 52 C 6 26 24 6 52 3 Z'), heart: () => P('M 50 92 C 10 62 0 42 6 24 C 13 4 40 4 50 26 C 60 4 87 4 94 24 C 100 42 90 62 50 92 Z'),
      line: () => line(''), arrow: () => line(' M 175 28 L 200 50 L 175 72'), speech: () => P('M 10 0 L 110 0 Q 120 0 120 10 L 120 65 Q 120 75 110 75 L 50 75 L 28 98 L 30 75 L 10 75 Q 0 75 0 65 L 0 10 Q 0 0 10 0 Z'),
    }
    const o = make[kind](); o.scale(s / 100); o.set({ name: kind[0].toUpperCase() + kind.slice(1) }); return this.put(o)
  }
  async addSvg(svg: string, name = 'Graphic', size = 3) {
    const r = await loadSVGFromString(svg), objs = r.objects.filter(Boolean) as FabricObject[]; if (!objs.length) throw new Error('This SVG has nothing to draw')
    const g = objs.length === 1 ? objs[0] : util.groupSVGElements(objs, r.options); g.scale((this.unit * size) / Math.max(g.width, g.height)); g.set({ name } as any); return this.put(g as any)
  }
  async addImage(b: Blob, meta: Obj = {}) {
    if (b.type === 'image/svg+xml') return this.addSvg(await b.text(), 'Graphic', 5)
    return this.addAsset(await putAsset(await shrink(b)), meta)
  }
  /* ---------- frames ---------- */
  onFill: (() => void) | null = null
  private over: (FabricImage & Obj) | null = null
  /** An empty shape waiting for a photo. */
  async addFrame(name: string, ratio: number, kind: string) {
    const im = (await FabricImage.fromURL(await assetUrl(await blankPicture(ratio)))) as FabricImage & Obj; im.set({ name: name + ' frame', look: { frame: true, empty: true } } as any)
    im.scale((this.unit * 4.5) / Math.max(im.width, im.height)); if (kind !== 'none') this.mask(im, kind, false); return this.put(im as any)
  }
  /** The frame under a point of the window, topmost first. */
  frameAt(x: number, y: number) {
    const r = this.stage.getBoundingClientRect(), v = this.canvas.viewportTransform, X = (x - r.left - v[4]) / v[0], Y = (y - r.top - v[5]) / v[3]
    return [...this.objects].reverse().find(o => { if (!isImage(o) || !o.look?.frame || o.locked || !o.visible) return false; const b = o.getBoundingRect(); return X >= b.left && X <= b.left + b.width && Y >= b.top && Y <= b.top + b.height }) as (FabricImage & Obj) | undefined
  }
  /** Put a picture or video in a frame, covering it from edge to edge. */
  async fill(o: FabricImage & Obj, url: string, meta: Obj = {}) {
    if (this.live?.o === o) this.stop(); const w = o.width, h = o.height; await o.setSrc(url); if (!this.objects.includes(o)) return o
    this.cover(o, w, h); o.set({ clip: undefined, name: 'Photo', ...meta, look: { ...o.look, ...meta.look, empty: undefined }, dirty: true } as any); o.applyFilters(); o.setCoords(); this.commit(); this.select([o]); return o
  }
  private cover(o: FabricImage & Obj, w: number, h: number) {
    const n = o.getOriginalSize(), k = Math.min(n.width / w, n.height / h); o.set({ width: w * k, height: h * k, cropX: (n.width - w * k) / 2, cropY: (n.height - h * k) / 2, scaleX: o.scaleX / k, scaleY: o.scaleY / k }); if (o.clipPath) this.mask(o, o.look?.mask ?? 'none', false)
  }
  /** A picture already on the page, dropped on a frame. */
  private async pour(o: FabricImage & Obj, f: FabricImage & Obj) {
    if (this.live?.o === o) this.stop(); const url = o.clip?.poster ?? o.getSrc(), filters = o.filters; this.canvas.discardActiveObject(); this.canvas.remove(o); f.filters = filters
    await this.fill(f, url, { name: o.name, clip: o.clip, look: { tune: o.look?.tune } })
  }
  /** Files dropped on a frame go inside it. */
  async drop(f: File, x: number, y: number) { const o = this.frameAt(x, y); if (o) this.select([o]); this.into = o ?? null; try { return await this.addFile(f) } finally { this.into = null } }
  private into: (FabricImage & Obj) | null = null
  async addAsset(id: string, meta: Obj = {}) {
    const a = this.active as any, f = this.into ?? (a && isImage(a) && a.look?.empty && !a.locked ? a : null); if (f) return this.fill(f, await assetUrl(id), meta)
    const im = await FabricImage.fromURL(await assetUrl(id)); im.set({ name: 'Photo', ...meta } as any)
    im.scale(Math.min((this.doc.w * 0.7) / im.width, (this.doc.h * 0.7) / im.height)); return this.put(im as any)
  }
  /* ---------- video and music ---------- */
  addFile(f: File): Promise<any> { return isVideo(f) ? this.addVideo(f) : isAudio(f) ? this.addMusic(f) : this.addImage(f) }
  async addVideo(f: File) {
    const { clip, poster } = await importVideo(f), len = clip.end - clip.start, first = !this.clips().length
    this.doc.pages = this.doc.pages.map((p, i) => i === this.page ? { ...p, seconds: first ? len : Math.max(p.seconds, len) } : p)
    return this.addAsset(poster, { name: f.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Video', clip: { ...clip, src: await assetUrl(clip.src.slice(6)), poster: await assetUrl(poster) } })
  }
  async addMusic(f: File) { this.setMusic(await importMusic(f)) }
  setMusic(m?: Music, done = true) { this.doc.music = m; done ? this.record() : this.emit() }
  clips() { return this.objects.filter(o => o.clip) }
  private live: { o: FO; l: Live; raf: number } | null = null
  get playing() { return !!this.live?.raf }
  private liveFor(o: FO) { if (this.live?.o !== o) { this.stop(); this.live = { o, l: new Live(o.clip), raf: 0 } } return this.live! }
  /** Show one moment of a video while its ends are being dragged. */
  async peek(o: FO, t: number) { const v = this.liveFor(o); this.pause(); await v.l.seek(t); if (this.live === v && v.l.paint()) { setFrame(o, v.l.canvas); this.canvas.requestRenderAll() } }
  private pause() { if (this.live) { cancelAnimationFrame(this.live.raf); this.live.raf = 0; this.live.l.el.pause() } }
  /** Hold the picture where it is. */
  halt() { if (this.playing) { this.pause(); this.emit() } }
  /** Where a video is now, in seconds of the original. */
  clock(o: FO) { return this.live?.o === o ? this.live.l.el.currentTime : null }
  /** `from` is in seconds of what is kept. */
  async play(o: FO, from = 0) {
    const v = this.liveFor(o), c: Clip = o.clip; this.pause(); v.raf = 1; this.emit(); try { await v.l.seek(toSource(c, from)); if (this.live !== v || !v.raf) return; await v.l.el.play() } catch (x) { if (this.live === v && v.raf) { this.stop(); throw x } return }
    const tick = () => { if (this.live !== v || !v.raf) return; const now = v.l.el.currentTime, skip = c.cuts?.find(([a, b]) => now >= a && now < b - 0.02); if (v.l.el.ended || now >= kept(c).at(-1)![1]) return this.stop(); if (skip && !v.l.el.seeking) v.l.el.currentTime = skip[1]; if (v.l.paint()) { setFrame(o, v.l.canvas); this.canvas.requestRenderAll() } v.raf = requestAnimationFrame(tick) }; tick()
  }
  /** Back to the still picture. */
  stop() {
    const v = this.live; if (!v) return; this.pause(); this.live = null; v.l.close(); this.emit()
    still(v.o.clip.poster).then(i => { if (this.live?.o !== v.o && this.objects.includes(v.o)) { setFrame(v.o, i); this.canvas.requestRenderAll() } }, () => {})
  }
  private cut = 0
  /** Only the newest trim counts: reading its still takes a moment, and another edit may start meanwhile. */
  setParts(o: FO, list: Span[]) {
    const c: Clip = o.clip, next = { ...c, ...fromParts(list, c.length) }
    if (String(kept(next)) !== String(kept(c))) return this.reclip(o, next)
    o.set({ clip: next } as any); this.commit(); return Promise.resolve()
  }
  private async reclip(o: FO, next: Clip) {
    const c: Clip = o.clip, old = lasts(c), len = lasts(next), at = kept(next)[0][0], mine = ++this.cut
    if (at !== kept(c)[0][0]) { const b = await posterAt(c, at); if (b) next = { ...next, poster: await assetUrl(await putAsset(b)) } }
    const pic = await still(next.poster); if (mine !== this.cut || !this.objects.includes(o)) return
    // A page as long as its video stays that way.
    this.doc.pages = this.doc.pages.map((p, i) => i === this.page && Math.abs(p.seconds - old) < 0.06 ? { ...p, seconds: Math.max(len, ...this.clips().filter(x => x !== o).map(x => lasts(x.clip))) } : p)
    o.set({ clip: { ...next, volume: o.clip.volume } } as any); if (this.live?.o === o) this.stop(); setFrame(o, pic); this.commit()
  }
  /** Leave stretches of the video out. Times are seconds of the original. `exact` keeps them as given. */
  async cutOut(o: FO, spans: Span[], { fresh = false, exact = false } = {}) {
    const c: Clip = o.clip, l = c.sound && !exact && spans.length ? await loudness(c.src) : null
    const cuts = tidy([...(fresh ? [] : c.cuts ?? []), ...spans.map(([a, b]) => (l ? [a <= 0 ? 0 : quietest(l, a), b >= c.length ? b : quietest(l, b)] : [a, b]) as Span)], c.length), next = { ...c, cuts: cuts.length ? cuts : undefined }
    if (lasts(next) < 0.2) throw new Error('That would cut the whole video'); await this.reclip(o, next)
  }
  /** Take out every pause. Says how much time that saved. */
  async cutPauses(o: FO) { const c: Clip = o.clip, was = lasts(c), found = pauses(await loudness(c.src)).filter(([a, b]) => b > c.start && a < c.end); if (found.length) await this.cutOut(o, found, { exact: true }); return was - lasts(o.clip) }
  /** Captions follow the video: cut a sentence and its caption goes too. */
  async caption(o: FO, words?: Said[]) {
    const c: Clip = o.clip, said = words ?? (await listen(c.src).done); if (!said.length) throw new Error('No words were heard in this video.'); const caps: Caps = { src: c.src, words: said }, first = lines(said, c)[0]?.t ?? said[0].t.trim(), old = this.objects.find(x => x.caps?.src === c.src)
    if (!this.objects.includes(o)) throw new Error('Open the page with the video first.')
    if (old) { old.set({ caps, text: first } as any); old.initDimensions(); this.commit(); return old }
    const { w, h } = this.doc, t = await this.addText(first, 1, { fontFamily: 'Inter Variable', fontWeight: 700, fontSize: Math.round(Math.min(w, h) * 0.058), fill: '#ffffff', textBackgroundColor: 'rgba(0,0,0,0.65)', textAlign: 'center', width: w * 0.84 })
    t!.set({ name: 'Captions', caps, editable: false } as any); t!.setPositionByOrigin(new Point(w / 2, h * 0.86), 'center', 'center'); t!.setCoords(); this.commit(); return t
  }
  setVolume(o: FO, volume: number, done = true) { o.set({ clip: { ...o.clip, volume } } as any); if (this.live?.o === o) this.live.l.el.volume = volume; done ? this.commit() : this.emit() }
  /** Swap the picture and keep the frame: same place, size, crop shape and effects. */
  async replaceImage(o: FabricImage & Obj, b: Blob, keepCrop = false) {
    const id = await putAsset(await shrink(b)), w = o.width, h = o.height, cx = o.cropX, cy = o.cropY, old = o.getOriginalSize()
    await o.setSrc(await assetUrl(id)); const n = o.getOriginalSize()
    if (keepCrop) { const kx = n.width / old.width, ky = n.height / old.height; o.set({ width: w * kx, height: h * ky, cropX: cx * kx, cropY: cy * ky, scaleX: o.scaleX / kx, scaleY: o.scaleY / ky }) }
    else this.cover(o, w, h)
    if (o.look?.empty) o.set({ look: { ...o.look, empty: undefined }, name: 'Photo' } as any)
    o.applyFilters(); o.setCoords(); this.commit()
  }
  onCrop: (() => void) | null = null
  /** Keep one part of a picture, given in its own pixels. What stays does not move or change size. A page that was just this picture shrinks with it. */
  cropTo(o: FabricImage & Obj, b: Area) {
    const r = o.getBoundingRect(), full = this.objects.length === 1 && this.doc.pages.length === 1 && Math.abs(r.left) < 1.5 && Math.abs(r.top) < 1.5 && Math.abs(r.width - this.doc.w) < 1.5 && Math.abs(r.height - this.doc.h) < 1.5
    const c = new Point(b.x + b.w / 2 - o.cropX - o.width / 2, b.y + b.h / 2 - o.cropY - o.height / 2).transform(o.calcTransformMatrix())
    o.set({ width: b.w, height: b.h, cropX: b.x, cropY: b.y, look: { ...o.look, crop: undefined }, dirty: true }); o.setPositionByOrigin(c, 'center', 'center'); if (o.look?.mask) this.mask(o, o.look.mask, false); o.setCoords(); this.commit()
    if (full) { this.select([o]); return this.fitPage() }
  }
  mask(o: FO, kind: string, done = true) {
    const w = o.width, h = o.height, m = Math.min(w, h), at = { left: -w / 2, top: -h / 2 }; let c: any
    if (kind === 'rounded') c = new Rect({ ...at, width: w, height: h, rx: m * 0.12, ry: m * 0.12, strokeWidth: 0 })
    if (kind === 'circle') c = new Circle({ left: -m / 2, top: -m / 2, radius: m / 2, strokeWidth: 0 })
    if (kind === 'arch') c = new Path(`M 0 ${h} L 0 ${m / 2} A ${w / 2} ${m / 2} 0 0 1 ${w} ${m / 2} L ${w} ${h} Z`, { ...at, strokeWidth: 0 })
    if (kind === 'pill') c = new Rect({ ...at, width: w, height: h, rx: m / 2, ry: m / 2, strokeWidth: 0 })
    if (OUTLINES[kind]) { c = new Path(OUTLINES[kind], { strokeWidth: 0 }); c.set({ ...at, scaleX: w / c.width, scaleY: h / c.height }) }
    o.set({ clipPath: c, look: { ...o.look, mask: kind }, dirty: true }); if (done) this.commit()
  }
  filter(o: FabricImage & Obj, v: Obj, done = true) {
    const f: any[] = [], F = filters as any
    if (v.brightness) f.push(new F.Brightness({ brightness: v.brightness })); if (v.contrast) f.push(new F.Contrast({ contrast: v.contrast })); if (v.saturation) f.push(new F.Saturation({ saturation: v.saturation }))
    if (v.hue) f.push(new F.HueRotation({ rotation: v.hue })); if (v.blur) f.push(new F.Blur({ blur: v.blur })); if (v.noise) f.push(new F.Noise({ noise: v.noise })); if (v.pixelate > 1) f.push(new F.Pixelate({ blocksize: v.pixelate }))
    if (v.grey) f.push(new F.Grayscale()); if (v.sepia) f.push(new F.Sepia()); if (v.tint) f.push(new F.BlendColor({ color: v.tint, mode: 'screen', alpha: 0.55 }))
    o.filters = f; o.set('look', { ...o.look, tune: v }); o.applyFilters(); done ? this.commit() : this.canvas.requestRenderAll(); this.emit()
  }
  set(props: Obj, done = true) {
    for (const o of this.selection) {
      if (props.fontSize && isText(o)) o.set({ ...props, fontSize: props.fontSize / o.scaleY }); else o.set(props as any)
      if ('locked' in props) applyLock(o); if (isText(o)) { o.initDimensions(); if (o.curve) this.curve(o, o.curve, false) } o.setCoords()
    }
    done ? this.commit() : (this.canvas.requestRenderAll(), this.emit())
  }
  async setFont(f: string) { await ensureFonts(JSON.stringify({ fontFamily: f })); this.set({ fontFamily: f }) }
  effect(kind: string) {
    for (const o of this.selection) if (isText(o)) {
      const c = String(o.look?.base ?? o.fill), s = o.fontSize
      const r: Obj = { fill: c, stroke: null, strokeWidth: 0, shadow: null, paintFirst: 'fill', textBackgroundColor: '', look: { ...o.look, fx: kind, base: c } }
      if (kind === 'lift') r.shadow = new Shadow({ color: 'rgba(0,0,0,.35)', blur: s * 0.18, offsetX: 0, offsetY: s * 0.06 })
      if (kind === 'offset') r.shadow = new Shadow({ color: '#F2B544', blur: 0, offsetX: s * 0.05, offsetY: s * 0.05 })
      if (kind === 'outline') Object.assign(r, { fill: 'transparent', stroke: c, strokeWidth: s * 0.025 })
      if (kind === 'sticker') Object.assign(r, { stroke: '#ffffff', strokeWidth: s * 0.16, paintFirst: 'stroke', strokeLineJoin: 'round', shadow: new Shadow({ color: 'rgba(0,0,0,.25)', blur: s * 0.08, offsetX: 0, offsetY: s * 0.03 }) })
      if (kind === 'glow') Object.assign(r, { fill: '#ffffff', shadow: new Shadow({ color: c, blur: s * 0.4, offsetX: 0, offsetY: 0 }) })
      if (kind === 'marker') r.textBackgroundColor = '#F2D65C'
      o.set(r); o.initDimensions()
    }
    this.commit()
  }
  /** Bend text along an arc. Bent text is a single line, so it swaps between Textbox and IText. */
  curve(o: FO, amount: number, done = true) {
    const c = o.getCenterPoint(), { type, version, path, ...props } = o.toObject() as any
    const keep = { ...props, curve: amount, shadow: o.shadow, clipPath: undefined, left: 0, top: 0 }; let n: FO
    if (!amount) n = new Textbox(o.text, { ...keep, width: Math.min(this.doc.w * 0.8, o.width * 1.02) }) as any
    else {
      const flat = o.text.replace(/\n/g, ' '), len = new FabricText(flat, { ...keep, curve: 0 }).width * 1.03, ang = (Math.abs(amount) / 100) * Math.PI * 1.9, r = len / ang, up = amount > 0
      const pt = (a: number) => `${r * Math.sin(a)} ${up ? -r * Math.cos(a) : r * Math.cos(a)}`
      n = new IText(flat, { ...keep, width: undefined, textAlign: 'left', editable: false, path: new Path(`M ${pt(-ang / 2)} A ${r} ${r} 0 ${ang > Math.PI ? 1 : 0} ${up ? 1 : 0} ${pt(ang / 2)}`, { fill: '', stroke: '', strokeWidth: 0 }) } as any) as any
    }
    n.setPositionByOrigin(c, 'center', 'center'); n.setCoords(); const i = this.objects.indexOf(o); if (i < 0) return
    this.canvas.remove(o); this.canvas.insertAt(i, n); this.canvas.setActiveObject(n); done ? this.commit() : this.canvas.requestRenderAll()
  }
  chart(spec: ChartSpec, old?: FO) {
    const g = chartGroup(spec); g.set({ chart: spec, name: spec.kind === 'table' ? 'Table' : 'Chart' } as any)
    if (!old) { g.scale((this.unit * 6) / Math.max(g.width, g.height)); return this.put(g as any) }
    const c = old.getCenterPoint(), i = this.objects.indexOf(old); g.set({ id: old.id, angle: old.angle, opacity: old.opacity, anim: old.anim } as any); g.scale(old.getScaledWidth() / g.width); g.setPositionByOrigin(c, 'center', 'center'); g.setCoords()
    this.canvas.remove(old); this.canvas.insertAt(i, g); this.canvas.setActiveObject(g); this.commit(); return g
  }
  async qr(url: string, color = '#12241D', old?: FO) {
    const { create } = await import('qrcode'), m = create(url, { errorCorrectionLevel: 'M' }).modules, n = m.size; let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m.get(y, x)) d += `M${x} ${y}h1v1h-1z`
    // A white quiet zone sits behind the code so it scans on any background.
    const g = new Group([new Rect({ left: -3, top: -3, width: n + 6, height: n + 6, fill: '#ffffff', strokeWidth: 0 }), new Path(d, { fill: color, strokeWidth: 0 })]); g.set({ qr: url, name: 'QR code' } as any)
    if (!old) { g.scale((this.unit * 2.6) / g.width); return this.put(g as any) }
    const c = old.getCenterPoint(), i = this.objects.indexOf(old); g.scale(old.getScaledWidth() / g.width); g.setPositionByOrigin(c, 'center', 'center'); this.canvas.remove(old); this.canvas.insertAt(i, g); this.canvas.setActiveObject(g); this.commit(); return g
  }
  gradient(a: string, b: string, angle = 90) {
    const mk = (w: number, h: number, dx = 0, dy = 0) => { const t = (angle * Math.PI) / 180, x = Math.cos(t), y = Math.sin(t), l = (Math.abs(x) * w + Math.abs(y) * h) / 2; return new Gradient({ type: 'linear', gradientUnits: 'pixels', coords: { x1: w / 2 - x * l + dx, y1: h / 2 - y * l + dy, x2: w / 2 + x * l + dx, y2: h / 2 + y * l + dy }, colorStops: [{ offset: 0, color: a }, { offset: 1, color: b }] }) }
    if (this.selection.length) this.selection.forEach(o => o.set('fill', mk(o.width, o.height))); else this.canvas.backgroundColor = mk(this.doc.w, this.doc.h) as any
    this.commit()
  }
  background(c: string, done = true) { this.canvas.backgroundColor = c; done ? this.commit() : this.canvas.requestRenderAll(); this.emit() }
  remove() { const s = this.selection.filter(o => !o.locked); this.canvas.discardActiveObject(); this.canvas.remove(...s); this.commit() }
  private take() { const s = this.selection; if (!s.length) return false; const sorted = this.objects.filter(o => s.includes(o)); this.canvas.discardActiveObject(); copied = { items: sorted.map(o => o.toObject()), w: this.doc.w, h: this.doc.h, page: this.doc.pages[this.page].id, ids: new Set(sorted.map(o => o.id)) }; this.select(sorted); return true }
  /** The computer's clipboard is told too, or a screenshot copied earlier would be pasted instead. */
  async copy() { if (this.take()) navigator.clipboard?.writeText(this.selection.map(o => isText(o) ? (o as any).text : o.name || 'Tintkite').join('\n')).catch(() => {}) }
  /** Same place as the original. It only steps aside when the original, or an earlier copy, is already there. */
  async paste() {
    const k = copied; if (!k) return; const list = await util.enlivenObjects<FO>(JSON.parse(JSON.stringify(k.items)))
    this.canvas.discardActiveObject(); this.settle(list, k.w, k.h)
    const there = this.objects.filter(o => k.ids.has(o.id)).map(o => o.getCenterPoint()), spots = list.map(o => o.getCenterPoint()), step = this.unit * 0.3; let n = 0
    while (spots.some(p => there.some(q => Math.abs(q.x - p.x - n * step) < 0.5 && Math.abs(q.y - p.y - n * step) < 0.5))) n++
    list.forEach(o => { o.set({ id: uid(), left: o.left + n * step, top: o.top + n * step }); k.ids.add(o.id); applyLock(o); o.setCoords(); this.canvas.add(o) }); this.select(list); this.commit()
  }
  /** Things copied from a page of another size keep their place and their share of the page. */
  private settle(list: FO[], W: number, H: number) {
    const { w, h } = this.doc; if (w === W && h === H) return
    const move = (o: FO, x: number, y: number, kx: number, ky = kx) => { o.set({ scaleX: o.scaleX * kx, scaleY: o.scaleY * ky }); o.setPositionByOrigin(new Point(x, y), 'center', 'center'); o.setCoords() }
    const rest = list.filter(o => {
      const b = o.getBoundingRect(), c = o.getCenterPoint(), wide = b.width >= W * 0.98, tall = b.height >= H * 0.98
      if ((wide || tall) && o instanceof Rect && !o.angle) move(o, c.x * w / W, c.y * h / H, w / W, h / H); else if (wide && tall) move(o, c.x * w / W, c.y * h / H, Math.max(w / W, h / H)); else return true
    }); if (!rest.length) return
    const b = rest.map(o => o.getBoundingRect()), l = Math.min(...b.map(q => q.left)), t = Math.min(...b.map(q => q.top)), x = (l + Math.max(...b.map(q => q.left + q.width))) / 2, y = (t + Math.max(...b.map(q => q.top + q.height))) / 2, to = samePlace(x, y, W, H, w, h)
    rest.forEach(o => { const c = o.getCenterPoint(); move(o, to.x + (c.x - x) * to.k, to.y + (c.y - y) * to.k, to.k) })
  }
  get hasClip() { return !!copied }
  /** From the menu: where the person clicked, unless the copy comes from another page. Then it keeps its place. */
  pasteAt(x: number, y: number) { return this.batch(async () => { const k = copied; if (!k) return; const here = k.page === this.doc.pages[this.page].id || this.objects.some(o => k.ids.has(o.id)); await this.paste(); const o = this.active, r = this.stage.getBoundingClientRect(), v = this.canvas.viewportTransform; if (!o || !here) return; o.setPositionByOrigin(new Point((x - r.left - v[4]) / v[0], (y - r.top - v[5]) / v[3]), 'center', 'center'); o.setCoords() }) }
  selectAll() { this.select(this.objects.filter(o => !o.locked && o.visible)) }
  toggleLock() { const on = !this.selection.some(o => o.locked); this.set({ locked: on }); this.select(this.selection) }
  editText() { const o = this.active as any; if (o instanceof IText && !this.stuck) { o.enterEditing(); o.selectAll(); this.canvas.requestRenderAll() } }
  async duplicate() { const k = copied; if (this.take()) await this.paste(); copied = k }
  copyStyle() { const o = this.active; if (!o) return; const keys = isText(o) ? ['fill', 'fontFamily', 'fontWeight', 'fontStyle', 'charSpacing', 'lineHeight', 'textAlign', 'shadow', 'stroke', 'strokeWidth', 'paintFirst', 'textBackgroundColor', 'look', 'opacity'] : ['fill', 'stroke', 'strokeWidth', 'shadow', 'opacity']; this.style = Object.fromEntries(keys.map(k => [k, (o as any)[k]])); this.emit() }
  pasteStyle() { if (this.style) this.set(this.style) } get hasStyle() { return !!this.style }
  group() { const s = this.objects.filter(o => this.selection.includes(o)); if (s.length < 2) return; this.canvas.discardActiveObject(); this.canvas.remove(...s); const g = new Group(s); g.set({ id: uid(), name: 'Group' } as any); this.canvas.add(g); this.canvas.setActiveObject(g); this.commit() }
  ungroup() { const g = this.active; if (!(g instanceof Group) || g instanceof ActiveSelection) return; this.canvas.remove(g); const l = g.removeAll() as FO[]; l.forEach(o => { o.set({ id: o.id ?? uid() }); o.setCoords() }); this.canvas.add(...l); this.select(l); this.commit() }
  order(to: 'front' | 'back' | 'up' | 'down') { const l = [...this.objects], s = this.selection; if (!s.length) return; restack(l.length, new Set(s.map(o => l.indexOf(o))), to).forEach((k, i) => this.canvas.moveObjectTo(l[k], i)); this.commit() }
  moveLayer(o: FO, i: number) { this.canvas.moveObjectTo(o, i); this.commit() }
  align(to: string) {
    const s = this.selection; if (!s.length) return; this.canvas.discardActiveObject()
    const b = s.map(o => o.getBoundingRect()), multi = s.length > 1, L = multi ? Math.min(...b.map(r => r.left)) : 0, T = multi ? Math.min(...b.map(r => r.top)) : 0, R = multi ? Math.max(...b.map(r => r.left + r.width)) : this.doc.w, B = multi ? Math.max(...b.map(r => r.top + r.height)) : this.doc.h
    const mv = (i: number, x: number, y: number) => { s[i].set({ left: s[i].left + x - b[i].left, top: s[i].top + y - b[i].top }); s[i].setCoords() }
    const spread = (ax: 'left' | 'top', dim: 'width' | 'height', lo: number, hi: number) => { const ord = b.map((_, i) => i).sort((p, q) => b[p][ax] - b[q][ax]), gap = (hi - lo - b.reduce((n, r) => n + r[dim], 0)) / (s.length - 1); let at = lo; for (const i of ord) { ax === 'left' ? mv(i, at, b[i].top) : mv(i, b[i].left, at); at += b[i][dim] + gap } }
    if (to === 'spreadX' && multi) spread('left', 'width', L, R); else if (to === 'spreadY' && multi) spread('top', 'height', T, B)
    else if (to === 'tidy' && multi) { const n = Math.ceil(Math.sqrt(s.length)), rows = Math.ceil(s.length / n), g = this.unit * 0.3, cw = Math.max(...b.map(r => r.width)), ch = Math.max(...b.map(r => r.height)), x0 = (L + R - n * cw - (n - 1) * g) / 2, y0 = (T + B - rows * ch - (rows - 1) * g) / 2
      b.map((_, i) => i).sort((p, q) => Math.round((b[p].top - b[q].top) / (ch / 2)) || b[p].left - b[q].left).forEach((i, k) => mv(i, x0 + (k % n) * (cw + g) + (cw - b[i].width) / 2, y0 + Math.floor(k / n) * (ch + g) + (ch - b[i].height) / 2)) }
    else b.forEach((r, i) => mv(i, to === 'left' ? L : to === 'center' ? (L + R - r.width) / 2 : to === 'right' ? R - r.width : r.left, to === 'top' ? T : to === 'middle' ? (T + B - r.height) / 2 : to === 'bottom' ? B - r.height : r.top))
    this.select(s); this.commit()
  }
  get stuck() { return this.selection.some(o => o.locked) }
  /** Arrow keys. `fine` moves exactly one pixel at any zoom. False when the item is locked. */
  nudge(x: number, y: number, fine = false) { const o = this.active; if (!o || this.stuck) return !o; const k = fine ? 1 : nudgeStep(this.zoom); o.set({ left: o.left + x * k, top: o.top + y * k }); o.setCoords(); this.commit(); return true }
  /** Type an exact place: the left or top edge of what is selected, measured from the page corner. */
  placeTo(side: 'x' | 'y', n: number) { const o = this.active; if (!o || this.stuck) return; const b = o.getBoundingRect(); if (side === 'x') o.set({ left: o.left + n - b.left }); else o.set({ top: o.top + n - b.top }); o.setCoords(); this.commit() }
  turnTo(n: number) { const o = this.active; if (!o || this.stuck) return; const c = o.getCenterPoint(); o.set({ angle: ((n % 360) + 360) % 360 }); o.setPositionByOrigin(c, 'center', 'center'); o.setCoords(); this.commit() }
  draw(on: boolean, color = '#12241D', width = 8, marker = false) {
    this.canvas.isDrawingMode = on; if (on) { const b = new PencilBrush(this.canvas); b.color = marker ? color + '66' : color; b.width = width; b.decimate = 3; this.canvas.freeDrawingBrush = b; this.canvas.discardActiveObject() } this.canvas.requestRenderAll(); this.emit()
  }
  get drawing() { return !!this.canvas?.isDrawingMode }
}

export function chartGroup({ kind, rows, colors }: ChartSpec) {
  const W = 800, H = 520, out: FabricObject[] = [], ink = '#12241D', max = Math.max(1, ...rows.map(r => r[1])), font = 'Inter Variable', n = rows.length || 1
  const label = (t: string, x: number, y: number, o: Obj = {}) => { const l = new FabricText(t, { fontFamily: font, fontSize: 24, fill: ink, ...o }); l.setPositionByOrigin(new Point(x, y), (o.ax ?? 'center') as any, 'center'); out.push(l) }
  const col = (i: number) => colors[i % colors.length]
  if (kind === 'table') rows.forEach((r, i) => { const h = 64; out.push(new Rect({ left: 0, top: i * h, width: W, height: h, fill: i ? (i % 2 ? '#ffffff' : '#EEF2F0') : colors[0], strokeWidth: 0 })); const fill = i ? ink : '#ffffff', fontWeight = i ? 400 : 700; label(r[0], 24, i * h + h / 2, { ax: 'left', fill, fontWeight }); label(String(r[1]), W - 24, i * h + h / 2, { ax: 'right', fill, fontWeight }) })
  else if (kind === 'bar') { const bw = W / n; rows.forEach((r, i) => { const h = Math.max(2, (Math.max(0, r[1]) / max) * H); out.push(new Rect({ left: i * bw + bw * 0.14, top: H - h, width: bw * 0.72, height: h, rx: 8, ry: 8, fill: colors[0], strokeWidth: 0 })); label(String(r[1]), i * bw + bw / 2, H - h - 24, { fontWeight: 700 }); label(r[0], i * bw + bw / 2, H + 30) }) }
  else if (kind === 'line') { const p = rows.map((r, i) => [n > 1 ? (i * W) / (n - 1) : W / 2, H - (r[1] / max) * H]); out.push(new Path('M ' + p.map(q => q.join(' ')).join(' L '), { fill: '', stroke: colors[0], strokeWidth: 7, strokeLineJoin: 'round', strokeLineCap: 'round' })); p.forEach(([x, y], i) => { out.push(new Circle({ left: x - 10, top: y - 10, radius: 10, fill: colors[0], strokeWidth: 0 })); label(String(rows[i][1]), x, y - 34, { fontWeight: 700 }); label(rows[i][0], x, H + 40) }) }
  else { const R = 260, sum = rows.reduce((a, r) => a + Math.max(0, r[1]), 0) || 1; let a = -Math.PI / 2; const q = kind === 'donut' ? R * 0.58 : 0
    rows.forEach((r, i) => { const s = Math.min((Math.max(0, r[1]) / sum) * Math.PI * 2, Math.PI * 1.9999), e = a + s, big = s > Math.PI ? 1 : 0, pt = (k: number, t: number) => `${R + k * Math.cos(t)} ${R + k * Math.sin(t)}`
      if (s > 0) out.push(new Path(q ? `M ${pt(R, a)} A ${R} ${R} 0 ${big} 1 ${pt(R, e)} L ${pt(q, e)} A ${q} ${q} 0 ${big} 0 ${pt(q, a)} Z` : `M ${R} ${R} L ${pt(R, a)} A ${R} ${R} 0 ${big} 1 ${pt(R, e)} Z`, { fill: col(i), stroke: '#ffffff', strokeWidth: 3 })); a = e
      const y = R - (n - 1) * 24 + i * 48; out.push(new Rect({ left: R * 2 + 50, top: y - 11, width: 22, height: 22, rx: 5, ry: 5, fill: col(i), strokeWidth: 0 })); label(`${r[0]}  ${Math.round((Math.max(0, r[1]) / sum) * 100)}%`, R * 2 + 86, y, { ax: 'left' }) }) }
  return new Group(out)
}

/* ---------- motion ---------- */
export const ANIMS = ['none', 'fade', 'rise', 'slide', 'pop', 'spin']
/** `times` reads exact frames in that order, for export. Without it, videos play in real time with sound. */
export async function motionPlayer(p: Page, w: number, h: number, scale: number, times?: number[]) {
  const c = await buildStatic(p, w, h, scale); let k = 0
  const all = (g: any): FO[] => g.getObjects().flatMap((o: any) => o instanceof Group ? all(o) : [o]), films = await Promise.all(all(c).filter(o => o.clip).map(async o => ({ o, live: times ? null : new Live(o.clip), read: times ? await frames(o.clip, times) : null })))
  const texts = all(c).filter(o => o.caps).flatMap(o => { const f = films.find(x => x.o.clip.src === o.caps.src); return f ? [{ o, q: o.getRelativeCenterPoint(), clip: f.o.clip as Clip }] : [] })
  const items = c.getObjects().filter((o: any) => !o.caps && o.anim && o.anim !== 'none').map((o: any) => ({ o, delay: 0.1 + k++ * 0.12, c: o.getCenterPoint(), sx: o.scaleX, sy: o.scaleY, op: o.opacity, an: o.angle }))
  return { canvas: c, async close() { for (const f of films) { f.live?.close(); await f.read?.close() } await c.dispose() }, async draw(t: number) {
    for (const f of films) if (f.live) { f.live.sync(t); if (f.live.paint()) setFrame(f.o, f.live.canvas) } else { const el = await f.read!.next(); if (el) setFrame(f.o, el) }
    for (const { o, q, clip } of texts) { const at = toSource(clip, t), line = t < lasts(clip) && lines(o.caps.words, clip).find(l => at >= l.a && at < l.b); o.visible = !!line; if (line && line.t !== o.text) { o.set({ text: line.t }); o.initDimensions(); o.setPositionByOrigin(q, 'center', 'center') } }
    for (const { o, delay, c: q, sx, sy, op, an } of items) {
      const x = Math.min(1, Math.max(0, (t - delay) / 0.7)), e = 1 - (1 - x) ** 3, z = o.anim === 'pop' ? Math.max(0.001, x < 1 ? 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2 : 1) : 1
      o.set({ opacity: op * Math.min(1, x * 2), scaleX: sx * z, scaleY: sy * z, angle: an + (o.anim === 'spin' ? (e - 1) * 90 : 0) })
      o.setPositionByOrigin(new Point(q.x - (o.anim === 'slide' ? (1 - e) * w * 0.15 : 0), q.y + (o.anim === 'rise' ? (1 - e) * h * 0.08 : 0)), 'center', 'center')
    }
    c.renderAll()
  } }
}
