import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { BarChart3, ChevronLeft, Image, LayoutTemplate, Palette, Pencil, Play, Plus, Redo2, Search, Shapes as ShapesI, SlidersHorizontal, Sparkles, Type, Undo2, Files, Maximize } from 'lucide-react'
import { FORMATS, uid, type Doc, type Page } from '../lib/types'
import { addVersion, assetUrl, putDoc, versions, type Version } from '../lib/db'
import { Engine, isImage, isText, motionPlayer, newPage, thumb } from '../lib/engine'
import { contrast, fillFields, parseCsv, toHex } from '../lib/layout'
import { exportDoc, type Kind } from '../lib/export'
import { hasVideo } from '../lib/video'
import { Btn, Modal, Num, pick, useApp } from './bits'
import { BrandPanel, DataPanel, DrawPanel, Layouts, Photos, Shapes, TextPanel } from './Panels'
import { Inspector } from './Inspector'
import { AiPanel } from './AiPanel'
import { Menu, type At } from './Menu'
import { Timeline } from './Timeline'
import { Cropper } from './Cropper'
import { host } from '../lib/ai'
import { keys, screen } from '../lib/platform'
const DOCK = [['AI', Sparkles, AiPanel], ['Layouts', LayoutTemplate, Layouts], ['Text', Type, TextPanel], ['Shapes', ShapesI, Shapes], ['Media', Image, Photos], ['Data', BarChart3, DataPanel], ['Draw', Pencil, DrawPanel], ['Brand', Palette, BrandPanel]] as const
export function Editor({ doc, onExit, onOpen }: { doc: Doc; onExit: () => void; onOpen: (d: Doc) => void }) {
  const { toast } = useApp(), e = useMemo(() => new Engine({ ...doc }), []), stage = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false)
  const [panel, setPanel] = useState(''), [modal, setModal] = useState(''), [sheet, setSheet] = useState<'' | 'edit' | 'pages'>(''), [menu, setMenu] = useState<At | null>(null), openMenu = useCallback((x: number, y: number) => setMenu({ x, y }), []); useSyncExternalStore(e.subscribe, e.snapshot)
  useEffect(() => {
    const c = document.createElement('canvas'); stage.current!.appendChild(c); e.onSave = async d => { try { await putDoc(d) } catch (x) { toast('Could not save. Free up some space on this device.', true); throw x } }
    e.onMenu = openMenu; e.onCrop = () => { e.halt(); setModal('crop') }; e.onFill = async () => { const [f] = await pick('image/*,video/*'); if (f) e.addFile(f).catch((y: any) => toast(y?.message || 'That file could not be opened.')) }; e.mount(c, stage.current!).then(() => { setReady(true); host.engine = e; if (e.objects.length === 1 && isImage(e.objects[0]) && !e.objects[0].locked) e.select(e.objects); addVersion(structuredClone(doc)).catch(() => {}) }, x => { console.error(x); toast('This design could not be opened.') }); (window as any).tintkite = e
    const hide = () => { if (document.visibilityState === 'hidden') { e.flush().catch(() => {}) } }; document.addEventListener('visibilitychange', hide)
    return () => { document.removeEventListener('visibilitychange', hide); if (host.engine === e) host.engine = null; e.dispose(); stage.current?.replaceChildren() }
  }, [])
  const exit = async () => { await e.flush().catch(() => {}); onExit() }, close = useCallback(() => setPanel(''), [])
  useEffect(() => { screen.back = () => { if (menu) setMenu(null); else if (modal) setModal(''); else if (panel || sheet) { setPanel(''); setSheet('') } else exit(); return true }; return () => { screen.back = null } })
  const actions: [string, string, () => any][] = [
    ['Export', '⌘E', () => setModal('export')], ['Resize', '', () => setModal('resize')], ['Check design', '', () => setModal('check')], ['Fill from a spreadsheet', '', () => setModal('bulk')], ['Earlier versions', '', () => setModal('history')], ['Present', '', () => setModal('present')],
    ['Duplicate', '⌘D', () => e.duplicate()], ['Copy style', '⌥⌘C', () => e.copyStyle()], ['Paste style', '⌥⌘V', () => e.pasteStyle()], ['Group', '⌘G', () => e.group()], ['Ungroup', '⇧⌘G', () => e.ungroup()], ['Select everything', '⌘A', () => e.selectAll()], ['Lock or unlock', '⇧⌘L', () => e.toggleLock()], ['Turn snapping ' + (e.snapping ? 'off' : 'on'), '', () => e.setSnapping(!e.snapping)],
    ...(isImage(e.active!) && !(e.active as any).look?.empty ? [['Crop', '', () => setModal('crop')] as [string, string, () => any]] : []), ['Bring to front', ']', () => e.order('front')], ['Bring forward', '⌘]', () => e.order('up')], ['Send backward', '⌘[', () => e.order('down')], ['Send to back', '[', () => e.order('back')], ['Space evenly across', '', () => e.align('spreadX')], ['Space evenly down', '', () => e.align('spreadY')], ['Tidy into a grid', '', () => e.align('tidy')], ['Add page', '', () => e.addPage()], ['Duplicate page', '', () => e.copyPage()], ['Fit to screen', '⌘0', () => e.fit()],
    ...DOCK.map(([n]) => ['Add: ' + n, '', () => setPanel(n)] as [string, string, () => any]),
  ]
  useEffect(() => {
    const k = (x: KeyboardEvent) => {
      const m = x.metaKey || x.ctrlKey, t = x.target as HTMLElement, key = x.key.toLowerCase(); if (modal === 'present') return
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !(t as any).type?.match(/range|color/)) return; if ((e.active as any)?.isEditing || document.querySelector('dialog[open]')) return
      const go = (f: () => any) => { x.preventDefault(); f() }
      if (m && key === 'k') go(() => setModal('find')); else if (m && key === 'e') go(() => setModal('export')); else if (m && key === 'z') go(() => x.shiftKey ? e.redo() : e.undo()); else if (m && key === 'y') go(() => e.redo())
      else if (m && x.altKey && x.code === 'KeyC') go(() => e.copyStyle()); else if (m && x.altKey && x.code === 'KeyV') go(() => e.pasteStyle()); else if (m && key === 'c') go(() => e.copy()); else if (m && key === 'x') go(async () => { await e.copy(); e.remove() }); else if (m && key === 'd') go(() => e.duplicate()); else if (m && key === 'a') go(() => e.selectAll()); else if (m && x.shiftKey && key === 'l') go(() => e.toggleLock()); else if (m && x.code === 'BracketRight') go(() => e.order('up')); else if (m && x.code === 'BracketLeft') go(() => e.order('down'))
      else if ((key === 'contextmenu' || (key === 'f10' && x.shiftKey)) && e.active) go(() => { const b = e.active!.getBoundingRect(), v = e.canvas.viewportTransform, r = stage.current!.getBoundingClientRect(); openMenu(r.left + (b.left + b.width / 2) * v[0] + v[4], r.top + (b.top + b.height / 2) * v[3] + v[5]) })
      else if (m && key === 'g') go(() => x.shiftKey ? e.ungroup() : e.group()); else if (m && key === '0') go(() => e.fit()); else if (m && (key === '=' || key === '+')) go(() => e.zoomBy(1.2)); else if (m && key === '-') go(() => e.zoomBy(1 / 1.2))
      else if (key === 'delete' || key === 'backspace') go(() => e.remove()); else if (key === 'escape') { setPanel(''); e.select([]) } else if (key === ']') e.order('front'); else if (key === '[') e.order('back')
      else if (key.startsWith('arrow') && e.active && (t as any).type !== 'range') { const s = x.shiftKey ? 10 : 1; go(() => { if (!e.nudge(key === 'arrowleft' ? -s : key === 'arrowright' ? s : 0, key === 'arrowup' ? -s : key === 'arrowdown' ? s : 0, m)) toast('This is locked. Unlock it to move it.') }) }
    }
    const paste = async (x: ClipboardEvent) => { if (/INPUT|TEXTAREA/.test((x.target as HTMLElement).tagName) || (e.active as any)?.isEditing) return; const f = [...(x.clipboardData?.files ?? [])].filter(q => q.type.startsWith('image/')); if (f.length) for (const q of f) await e.addImage(q); else e.paste() }
    window.addEventListener('keydown', k); window.addEventListener('paste', paste); return () => { window.removeEventListener('keydown', k); window.removeEventListener('paste', paste) }
  }, [modal])
  useEffect(() => { if (modal) e.halt() }, [modal])
  const P = DOCK.find(d => d[0] === panel)?.[2], films = ready ? e.clips() : [], film = films.find(o => o === e.active) ?? films[0]
  return <div className={'editor' + (film ? ' cutting' : '')}>
    <header><Btn icon={ChevronLeft} label="All designs" onClick={exit} /><input className="title" aria-label="Design name" defaultValue={e.doc.name} onBlur={x => e.rename(x.target.value.trim() || 'Untitled')} onKeyDown={x => x.key === 'Enter' && (x.target as any).blur()} /><Btn icon={Undo2} label="Undo" disabled={!e.canUndo} onClick={() => e.undo()} /><Btn icon={Redo2} label="Redo" disabled={!e.canRedo} onClick={() => e.redo()} /><span className="gap" /><Btn icon={Search} label="Find any action" onClick={() => setModal('find')} /><Btn icon={Play} label="Present" onClick={() => setModal('present')} /><button className="primary" onClick={() => setModal('export')}>Export</button></header>
    <aside className={'pages' + (sheet === 'pages' ? ' up' : '')}><Pages e={e} ready={ready} /></aside>
    <div className="stage" ref={stage} onPointerDownCapture={() => { if (panel && panel !== 'Draw' && panel !== 'AI') setPanel(''); setSheet('') }} onDragOver={x => x.preventDefault()} onDrop={async x => { x.preventDefault(); const { clientX, clientY } = x; for (const [i, f] of [...x.dataTransfer.files].entries()) try { await (i ? e.addFile(f) : e.drop(f, clientX, clientY)) } catch (y: any) { toast(y?.message || `${f.name} could not be opened.`) } }} />
    <button className="zoom" title="Fit to screen" aria-label="Fit to screen" onClick={() => e.fit()}><Maximize size={14} />{Math.round(e.zoom * 100)}%</button>
    {film && <Timeline key={film.id} e={e} o={film} onCaptions={() => { setPanel(''); setSheet('edit') }} />}
    {P && ready && <div className="pop" role="dialog" aria-label={panel}><P e={e} close={close} /></div>}
    {e.aiEdits > 0 && <div className="review" role="status"><span>AI edited this design</span><button className="mini" onClick={() => e.rejectAi()}>Undo all</button><button className="mini" onClick={() => e.keepAi()}>Keep</button></div>}
    <nav className="dock" aria-label="Add">{DOCK.map(([n, I]) => <button key={n} aria-pressed={panel === n} onClick={() => { setSheet(''); setPanel(panel === n ? '' : n) }}><I size={20} strokeWidth={1.75} />{n}</button>)}<button className="phone" aria-pressed={sheet === 'pages'} onClick={() => { setPanel(''); setSheet(sheet === 'pages' ? '' : 'pages') }}><Files size={20} strokeWidth={1.75} />Pages</button></nav>
    <button className="editpill" aria-pressed={sheet === 'edit'} onClick={() => { setPanel(''); if (sheet !== 'edit') e.reveal(); else e.fit(); setSheet(sheet === 'edit' ? '' : 'edit') }}><SlidersHorizontal size={16} />{sheet === 'edit' ? 'Done' : 'Edit'}</button>
    <aside className={'side' + (sheet === 'edit' ? ' up' : '')}>{ready && <Inspector e={e} onMenu={openMenu} onResize={() => setModal('resize')} />}</aside>
    {menu && <Menu e={e} at={menu} onClose={() => setMenu(null)} />}
    {modal === 'crop' && isImage(e.active!) && <Cropper e={e} o={e.active} onClose={() => setModal('')} />}
    {modal === 'find' && <Find actions={actions} onClose={() => setModal('')} />}{modal === 'export' && <Export e={e} onClose={() => setModal('')} />}{modal === 'resize' && <Resize e={e} onClose={() => setModal('')} />}{modal === 'check' && <Check e={e} onClose={() => setModal('')} />}{modal === 'bulk' && <Bulk e={e} onOpen={onOpen} onClose={() => setModal('')} />}{modal === 'history' && <History e={e} onClose={() => setModal('')} />}{modal === 'present' && <Present d={e.doc} at={e.page} onClose={() => setModal('')} />}
  </div>
}
const seen = new Map<string, string>()
function PageThumb({ p, d }: { p: Page; d: Doc }) {
  const [u, set] = useState(''); useEffect(() => { let on = true; const k = p.json + d.w + d.h, t = setTimeout(async () => { if (!seen.has(k)) { if (seen.size > 120) seen.clear(); seen.set(k, await thumb(p, d.w, d.h, 260)) } on && set(seen.get(k)!) }, u ? 250 : 0); return () => { on = false; clearTimeout(t) } }, [p.json, d.w, d.h])
  return <span className="pic" style={{ aspectRatio: `${d.w}/${d.h}` }}>{u && <img src={u} alt="" draggable={false} />}</span>
}
function Pages({ e, ready }: { e: Engine; ready: boolean }) {
  const [drag, setDrag] = useState(-1); if (!ready) return null
  return <>{e.doc.pages.map((p, i) => <button key={p.id} className="page" draggable aria-label={'Page ' + (i + 1)} aria-current={i === e.page} onClick={() => e.goto(i)} onDragStart={() => setDrag(i)} onDragOver={x => x.preventDefault()} onDrop={() => drag >= 0 && drag !== i && e.movePage(drag, i)} onKeyDown={x => { if (x.key === 'Delete') { x.stopPropagation(); e.dropPage(i) } }}><PageThumb p={p} d={e.doc} /></button>)}<button className="page add" aria-label="Add page" onClick={() => e.addPage()}><Plus size={18} /></button>{e.doc.pages.length > 1 && <button className="text" onClick={() => e.dropPage()}>Delete page</button>}</>
}
function Find({ actions, onClose }: { actions: [string, string, () => any][]; onClose: () => void }) {
  const [q, setQ] = useState(''), hits = actions.filter(a => a[0].toLowerCase().includes(q.toLowerCase())), run = (a?: (typeof actions)[0]) => { if (a) { onClose(); setTimeout(a[2]) } }
  return <Modal title="Find" onClose={onClose}><input autoFocus type="search" placeholder="What do you want to do?" aria-label="Find an action" value={q} onChange={x => setQ(x.target.value)} onKeyDown={x => x.key === 'Enter' && run(hits[0])} /><div className="list">{hits.map(a => <button key={a[0]} onClick={() => run(a)}>{a[0]}<kbd>{keys(a[1])}</kbd></button>)}</div></Modal>
}
const KINDS: [Kind, string, string][] = [['png', 'PNG', 'Sharp image'], ['jpg', 'JPG', 'Small image'], ['webp', 'WebP', 'Web image'], ['pdf', 'PDF', 'Print and share'], ['svg', 'SVG', 'Scales forever'], ['pptx', 'PowerPoint', 'Editable slides'], ['mp4', 'MP4', 'Video'], ['gif', 'GIF', 'Loop'], ['tintkite', 'Tintkite', 'Backup file']]
function Export({ e, onClose }: { e: Engine; onClose: () => void }) {
  const { toast } = useApp(), [k, setK] = useState<Kind>(hasVideo(e.doc) ? 'mp4' : 'png'), [scale, setS] = useState(1), [tr, setT] = useState(false), [bl, setB] = useState(false), [all, setA] = useState(true), [run, setRun] = useState(-1), n = e.doc.pages.length
  const go = async () => { setRun(0); try { await e.flush(); await exportDoc(e.doc, k, { scale, transparent: tr, bleed: bl, quality: 0.92, pages: all ? e.doc.pages.map((_, i) => i) : [e.page] }, setRun).then(where => toast(where || 'Exported')); onClose() } catch (x: any) { console.error(x); toast(x?.message ?? 'The export did not finish.'); setRun(-1) } }
  return <Modal title="Export" onClose={onClose}><div className="kinds">{KINDS.map(([id, l, d]) => <button key={id} aria-pressed={k === id} onClick={() => setK(id)}><b>{l}</b>{d}</button>)}</div>
    {['png', 'jpg', 'webp'].includes(k) && <label className="row"><span>Size</span><select value={scale} onChange={x => setS(+x.target.value)}>{[0.5, 1, 2, 3, 4].map(s => <option key={s} value={s}>{Math.round(e.doc.w * s)} × {Math.round(e.doc.h * s)}</option>)}</select></label>}
    {['png', 'webp', 'svg'].includes(k) && <label className="row"><span>Clear background</span><input type="checkbox" checked={tr} onChange={x => setT(x.target.checked)} /></label>}{k === 'pdf' && <label className="row"><span>Bleed and crop marks</span><input type="checkbox" checked={bl} onChange={x => setB(x.target.checked)} /></label>}{n > 1 && k !== 'tintkite' && <label className="row"><span>All {n} pages</span><input type="checkbox" checked={all} onChange={x => setA(x.target.checked)} /></label>}
    <button className="primary wide" disabled={run >= 0} onClick={go}>{run >= 0 ? `Exporting ${Math.round(run * 100)}%` : 'Export'}</button></Modal>
}
function Resize({ e, onClose }: { e: Engine; onClose: () => void }) {
  const { toast } = useApp(), [on, set] = useState<string[]>([]), [w, setW] = useState(String(e.doc.w)), [h, setH] = useState(String(e.doc.h)), [busy, setBusy] = useState(false)
  const own = { id: '', name: `${w} × ${h}`, w: Math.round(+w), h: Math.round(+h), dpi: e.doc.dpi }, picked = on.length ? FORMATS.filter(f => on.includes(f.id)) : [own], one = picked[0]
  const ok = on.length > 0 || (own.w >= 40 && own.h >= 40 && own.w <= 8000 && own.h <= 8000 && (own.w !== e.doc.w || own.h !== e.doc.h))
  const choose = (id: string) => { const n = on.includes(id) ? on.filter(x => x !== id) : [...on, id], f = FORMATS.find(x => x.id === n[0]); set(n); if (n.length === 1 && f) { setW(String(f.w)); setH(String(f.h)) } }
  const type = (f: (s: string) => void) => (x: React.ChangeEvent<HTMLInputElement>) => { set([]); f(x.target.value) }
  const run = async (f: () => Promise<void>) => { setBusy(true); try { await f(); onClose() } catch (x) { console.error(x); toast('The size could not be changed.'); setBusy(false) } }
  const here = () => run(async () => { await e.resize(one.w, one.h, one.dpi); toast('Resized') })
  const copies = () => run(async () => { await e.flush(); for (const f of picked) { const pages = e.refit(f.w, f.h).map(p => ({ ...p, id: uid() })), d: Doc = { ...e.doc, id: uid(), name: `${e.doc.name}, ${f.name}`, w: f.w, h: f.h, dpi: f.dpi, pages, updated: Date.now() }; d.thumb = await thumb(pages[0], f.w, f.h); await putDoc(d) } toast(picked.length > 1 ? `${picked.length} copies are in your designs` : 'The copy is in your designs') })
  return <Modal title="Resize" onClose={onClose}><div className="formats">{FORMATS.filter(f => f.w !== e.doc.w || f.h !== e.doc.h).map(f => <button key={f.id} aria-pressed={on.includes(f.id)} onClick={() => choose(f.id)}><i style={{ aspectRatio: `${f.w}/${f.h}`, [f.w > f.h ? 'width' : 'height']: 40 }} />{f.name}</button>)}</div>
    {on.length < 2 && <div className="inline"><input aria-label="Width in pixels" inputMode="numeric" value={w} onChange={type(setW)} /><span>×</span><input aria-label="Height in pixels" inputMode="numeric" value={h} onChange={type(setH)} /><span>px</span></div>}
    {on.length > 1 ? <button className="primary wide" disabled={busy} onClick={copies}>Make {on.length} copies</button> : <><button className="primary wide" disabled={!ok || busy} onClick={here}>Resize</button><button className="text" disabled={!ok || busy} onClick={copies}>Make a copy instead</button></>}</Modal>
}
function Check({ e, onClose }: { e: Engine; onClose: () => void }) {
  const bg = toHex(e.canvas.backgroundColor), list: [string, string, () => void][] = []
  for (const [i, o] of e.objects.entries()) {
    if (!o.visible) continue; const b = o.getBoundingRect(), n = isText(o) ? `“${o.text.replace(/\n/g, ' ').slice(0, 22)}”` : o.name ?? 'An item'
    if (b.left > e.doc.w || b.top > e.doc.h || b.left + b.width < 0 || b.top + b.height < 0) { list.push([`${n} is off the page`, 'Bring back', () => { o.setPositionByOrigin({ x: e.doc.w / 2, y: e.doc.h / 2 } as any, 'center', 'center'); o.setCoords(); e.commit() }]); continue }
    if (!isText(o)) continue; const px = o.fontSize * o.scaleY, min = Math.min(e.doc.w, e.doc.h) * 0.018
    if (px < min) list.push([`${n} may be too small to read`, 'Enlarge', () => { o.set({ fontSize: (min * 1.15) / o.scaleY }); o.initDimensions(); o.setCoords(); e.commit() }])
    // Only judge colour when nothing sits behind the text; over a shape or photo we cannot be sure.
    const c = o.getCenterPoint(), under = e.objects.slice(0, i).filter(x => x.visible && x.containsPoint(c)).pop(), ground = under ? (under.type === 'rect' || under.type === 'circle' ? toHex(under.fill) : '') : bg, fg = toHex(o.fill)
    if (ground && fg && contrast(fg, ground) < 3) list.push([`${n} is hard to read on its background`, 'Fix colour', () => { o.set({ fill: contrast('#ffffff', ground) > contrast('#12241D', ground) ? '#ffffff' : '#12241D' }); e.commit() }])
  }
  return <Modal title="Check design" onClose={onClose}>{list.length ? <div className="list">{list.map(([t, l, f], i) => <div className="row" key={i}><span>{t}</span><button className="mini" onClick={f}>{l}</button></div>)}</div> : <p className="empty">Everything reads well.</p>}</Modal>
}
function Bulk({ e, onOpen, onClose }: { e: Engine; onOpen: (d: Doc) => void; onClose: () => void }) {
  const { toast } = useApp(), fields = [...new Set([...e.doc.pages[e.page].json.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)].map(m => m[1]))]
  const go = async () => { const [f] = await pick('.csv,text/csv'); if (!f) return; const rows = parseCsv(await f.text()).slice(0, 300); if (!rows.length) return toast('That file has no rows.'); const miss = fields.filter(k => !(k in rows[0])); if (miss.length) return toast(`No column called ${miss.join(', ')}.`); await e.flush(); const d = e.data; onOpen({ ...e.doc, id: uid(), name: e.doc.name + ' set', updated: Date.now(), pages: rows.map(r => newPage(fillFields(d, r))) }) }
  return <Modal title="Fill from spreadsheet" onClose={onClose}>{fields.length ? <><p>One page per row, using {fields.join(', ')}.</p><button className="primary wide" onClick={go}>Choose a CSV file</button></> : <p>Type a column name in double braces, like {'{{name}}'}, in any text. Then come back here.</p>}</Modal>
}
function History({ e, onClose }: { e: Engine; onClose: () => void }) {
  const [v, set] = useState<Version[] | null>(null); useEffect(() => { versions(e.doc.id).then(set) }, [])
  return <Modal title="Earlier versions" onClose={onClose}><div className="list">{v?.map(x => <button key={x.id} onClick={async () => { await addVersion(structuredClone({ ...e.doc })); await e.restore(x.data); onClose() }}><span>{new Date(x.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span><kbd>{x.data.pages.length} {x.data.pages.length === 1 ? 'page' : 'pages'}</kbd></button>)}</div>{v?.length === 0 && <p className="empty">None yet.</p>}</Modal>
}
function Present({ d, at, onClose }: { d: Doc; at: number; onClose: () => void }) {
  const [i, set] = useState(at), box = useRef<HTMLDivElement>(null), go = (n: number) => set(x => Math.max(0, Math.min(d.pages.length - 1, x + n)))
  useEffect(() => { box.current?.focus(); document.documentElement.requestFullscreen?.().catch(() => {}); return () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) } }, [])
  useEffect(() => { let raf = 0, dead = false, player: any; const W = innerWidth, H = innerHeight, s = Math.min(W / d.w, H / d.h) * Math.min(2, devicePixelRatio)
    motionPlayer(d.pages[i], d.w, d.h, s).then(m => { player = m; if (dead) return m.close(); const el = m.canvas.getElement(); m.draw(0); box.current!.replaceChildren(el); el.style.cssText = 'max-width:100vw;max-height:100vh;width:auto;height:auto'; const t0 = performance.now(), f = () => { const t = (performance.now() - t0) / 1000; if (dead) return; m.draw(t); if (t < Math.max(6, d.pages[i].seconds + 0.5)) raf = requestAnimationFrame(f) }; f() }); return () => { dead = true; cancelAnimationFrame(raf); player?.close() } }, [i])
  useEffect(() => { if (!d.music) return; const a = new Audio(); let off = false; a.loop = true; a.volume = d.music.volume; assetUrl(d.music.src.slice(6)).then(u => { if (!off) { a.src = u; a.play().catch(() => {}) } }); return () => { off = true; a.pause(); a.removeAttribute('src') } }, [])
  return <div className="present" tabIndex={-1} ref={box} role="dialog" aria-label="Presenting" onKeyDown={x => { if (x.key === 'Escape') onClose(); if (/Right|Down| |Enter/.test(x.key)) go(1); if (/Left|Up/.test(x.key)) go(-1) }} onClick={x => { if (x.clientY < 60) return onClose(); x.clientX < innerWidth * 0.3 ? go(-1) : i === d.pages.length - 1 ? onClose() : go(1) }} />
}
