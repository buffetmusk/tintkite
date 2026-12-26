import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { FORMATS, uid, type Brand, type Doc, type Format } from '../lib/types'
import { DEFAULT_BRAND, dropDoc, getDoc, kv, listDocs, putDoc } from '../lib/db'
import { newPage, thumb } from '../lib/engine'
import { TEMPLATES, TEMPLATE_TAGS, type Template } from '../lib/templates'
import { openFile, OPENS } from '../lib/open'
import { Ctx, Modal, pick, Seg } from './bits'
import { Editor } from './Editor'
import { GUIDE, host, runTool, TOOLS } from '../lib/ai'
import { desk } from '../lib/chat'
desk?.ai.tools({ guide: GUIDE, list: TOOLS }); desk?.ai.onCall(runTool)

export const fresh = (name: string, w: number, h: number, dpi = 96, pages = [newPage()]): Doc => ({ id: uid(), name, w, h, dpi, pages, updated: Date.now() })
const cache = new Map<string, Promise<string>>()
export function TemplateThumb({ t }: { t: Template }) {
  const [src, set] = useState(''); useEffect(() => { let on = true; if (!cache.has(t.id)) cache.set(t.id, thumb(newPage(t.pages[0]), t.w, t.h, 520)); cache.get(t.id)!.then(u => on && set(u)); return () => { on = false } }, [t])
  return <span className="pic" style={{ aspectRatio: `${t.w}/${t.h}` }}>{src && <img src={src} alt="" />}</span>
}
export function App() {
  const [open, setOpen] = useState<Doc | null>(null), [brand, setB] = useState<Brand>(DEFAULT_BRAND), [msg, setMsg] = useState(''), t = useRef(0)
  useEffect(() => { kv.get('brand', DEFAULT_BRAND).then(setB) }, [])
  const toast = useCallback((s: string, sticky = false) => { setMsg(s); clearTimeout(t.current); if (!sticky) t.current = window.setTimeout(() => setMsg(''), 3200) }, [])
  const start = async (d: Doc) => { d.thumb ??= await thumb(d.pages[0], d.w, d.h).catch(() => undefined); await putDoc(d); setOpen(d) }
  const openFiles = async (fs: File[]) => { for (const f of fs) try { toast('Opening', true); await start(await openFile(f, s => toast(s, true))); toast('') } catch (e: any) { console.warn(e); toast(e?.message || 'That file could not be opened.') } }
  // Files opened with Tintkite from Finder or File Explorer.
  const latest = useRef(openFiles); latest.current = openFiles
  useEffect(() => { const get = async () => latest.current((await desk!.files.take()).map(f => new File([f.data as BlobPart], f.name))); if (desk) { desk.files.onNew(get); get() } }, [])
  host.create = (name, w, h, dpi) => start(fresh(name, w, h, dpi))
  return <Ctx.Provider value={{ toast, brand, setBrand: b => { setB(b); kv.set('brand', b) } }}>
    {open ? <Editor key={open.id} doc={open} onExit={() => setOpen(null)} onOpen={start} /> : <Home start={start} openFiles={openFiles} open={async id => { const d = await getDoc(id); if (d) setOpen(d) }} />}
    <div className={'toast' + (msg ? ' show' : '')} role="status">{msg}</div>
  </Ctx.Provider>
}
function Home({ start, open, openFiles }: { start: (d: Doc) => void; openFiles: (f: File[]) => void; open: (id: string) => void }) {
  const [docs, setDocs] = useState<Doc[] | null>(null), [q, setQ] = useState(''), [tag, setTag] = useState('All'), [make, setMake] = useState(false), [sel, setSel] = useState<Doc | null>(null), [lic, setLic] = useState('')
  const load = () => listDocs().then(setDocs, () => setDocs([])); useEffect(() => { load() }, [])
  const has = (s: string) => s.toLowerCase().includes(q.toLowerCase()), mine = (docs ?? []).filter(d => has(d.name)), temps = TEMPLATES.filter(t => (has(t.name) || has(t.tag)) && (tag === 'All' || t.tag === tag))
  return <main className="home" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); openFiles([...e.dataTransfer.files]) }}>
    <header><h1><svg viewBox="112 112 800 800" width="28" height="28" aria-hidden="true"><path d="M734 176L358 307L570 439Z" fill="#E5573F" /><path d="M734 176L782 572L570 439Z" fill="#F2B544" /><path d="M358 307L570 439L347 795Z" fill="#0B6B4F" /><path d="M782 572L570 439L347 795Z" fill="#8CCBB0" /><circle cx="295" cy="857" r="36" fill="#0B6B4F" /></svg>Tintkite</h1><label className="find"><Search size={17} /><input type="search" placeholder="Search" aria-label="Search designs" value={q} onChange={e => setQ(e.target.value)} /></label><button className="quiet" title="Open a photo, video, PDF, SVG or Tintkite file" onClick={async () => openFiles(await pick(OPENS))}>Open</button><button className="primary" onClick={() => setMake(true)}><Plus size={18} />New design</button></header>
    {mine.length > 0 && <section><h2>Yours</h2><div className="grid">{mine.map(d => <button key={d.id} className="tile" onClick={() => open(d.id)} onContextMenu={e => { e.preventDefault(); setSel(d) }}><span className="pic" style={{ aspectRatio: `${d.w}/${d.h}` }}>{d.thumb && <img src={d.thumb} alt="" />}</span><b>{d.name}</b></button>)}</div></section>}
    {(temps.length > 0 || !q) && <section><div className="head"><h2>Start from a layout</h2><Seg label="Kind" options={TEMPLATE_TAGS} value={tag} onPick={setTag} /></div><div className="grid">{temps.map(t => <button key={t.id} className="tile" onClick={() => start(fresh(t.name, t.w, t.h, FORMATS.find(f => f.w === t.w && f.h === t.h)?.dpi, t.pages.map(newPage)))}><TemplateThumb t={t} /><b>{t.name}</b></button>)}</div></section>}
    {q && !mine.length && !temps.length && <p className="empty">Nothing called “{q}”.</p>}
    <footer><button className="text" onClick={() => fetch('./licenses.txt').then(r => r.text()).then(setLic)}>Free and open source</button></footer>
    {lic && <Modal title="Licences" onClose={() => setLic('')}><pre>{lic}</pre></Modal>}
    {make && <NewDesign onClose={() => setMake(false)} start={start} />}
    {sel && <Modal title={sel.name} onClose={() => setSel(null)}><div className="stack"><button onClick={async () => { await putDoc({ ...sel, id: uid(), name: sel.name + ' copy', updated: Date.now() }); setSel(null); load() }}>Duplicate</button><button className="danger" onClick={async () => { await dropDoc(sel.id); setSel(null); load() }}>Delete for good</button></div></Modal>}
  </main>
}
function NewDesign({ onClose, start }: { onClose: () => void; start: (d: Doc) => void }) {
  const [w, setW] = useState('1200'), [h, setH] = useState('800')
  const ok = +w >= 40 && +h >= 40 && +w <= 8000 && +h <= 8000
  return <Modal title="New design" onClose={onClose}><div className="formats">{FORMATS.map((f: Format) => <button key={f.id} onClick={() => start(fresh(f.name, f.w, f.h, f.dpi))}><i style={{ aspectRatio: `${f.w}/${f.h}`, [f.w > f.h ? 'width' : 'height']: 40 }} />{f.name}</button>)}</div>
    <form className="inline" onSubmit={e => { e.preventDefault(); if (ok) start(fresh('Untitled', Math.round(+w), Math.round(+h))) }}><input aria-label="Width in pixels" inputMode="numeric" value={w} onChange={e => setW(e.target.value)} /><span>×</span><input aria-label="Height in pixels" inputMode="numeric" value={h} onChange={e => setH(e.target.value)} /><span>px</span><button disabled={!ok}>Use this size</button></form></Modal>
}
