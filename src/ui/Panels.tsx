import { useEffect, useMemo, useState } from 'react'
import { Engine, newPage } from '../lib/engine'
import { TEMPLATES, TEMPLATE_TAGS, PALETTES, type Template } from '../lib/templates'
import { colorsOf, paletteMap, parseCsv, refitPage, swapColors } from '../lib/layout'
import { addFont, label } from '../lib/fonts'
import { FontPick } from './FontPick'
import { FRAMES } from '../lib/frames'
import { assetUrl } from '../lib/db'
import { X } from 'lucide-react'
import type { ChartKind } from '../lib/types'
import { isVideo } from '../lib/video'
import { attach } from '../lib/attach'
import { TemplateThumb } from './App'
import { pick, Seg, Slide, useApp } from './bits'
type P = { e: Engine; close: () => void }
const SHAPES: [string, string][] = [['square', 'M10 10h80v80H10z'], ['rounded', 'M28 10h44a18 18 0 0 1 18 18v44a18 18 0 0 1-18 18H28a18 18 0 0 1-18-18V28a18 18 0 0 1 18-18z'], ['circle', 'M50 10a40 40 0 1 0 .1 0z'], ['triangle', 'M50 14 92 86H8z'], ['hexagon', 'M50 8 87 29v42L50 92 13 71V29z'], ['star', 'M50 8l11 29 31 2-24 19 8 30-26-17-26 17 8-30L8 39l31-2z'], ['burst', 'M50 6l8 13 14-7 2 15 16 0-4 15 12 8-12 8 4 15-16 0-2 15-14-7-8 13-8-13-14 7-2-15-16 0 4-15-12-8 12-8-4-15 16 0 2-15 14 7z'], ['arch', 'M20 92V42a30 30 0 0 1 60 0v50z'], ['half', 'M8 70a42 42 0 0 1 84 0z'], ['drop', 'M50 6c24 30 34 42 34 56a34 34 0 0 1-68 0c0-14 10-26 34-56z'], ['blob', 'M52 9c24-3 41 18 39 42-2 26-15 42-39 41C26 91 8 78 10 52 12 28 28 12 52 9z'], ['heart', 'M50 88C14 60 6 44 12 28c7-17 30-17 38 2 8-19 31-19 38-2 6 16-2 32-38 60z'], ['speech', 'M14 14h72a6 6 0 0 1 6 6v44a6 6 0 0 1-6 6H46L30 88V70H14a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z'], ['line', 'M8 47h84v6H8z'], ['arrow', 'M8 47h72L64 31l5-5 25 24-25 24-5-5 16-16H8z']]
export function Shapes({ e, close }: P) {
  const { brand } = useApp(), [q, setQ] = useState(''), [icons, setI] = useState<Record<string, any> | null>(null)
  useEffect(() => { if (q && !icons) import('lucide').then(m => setI(m.icons as any)) }, [q])
  const hits = useMemo(() => q && icons ? Object.entries(icons).filter(([n]) => n.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().includes(q.toLowerCase())).slice(0, 60) : [], [q, icons])
  const inner = (n: any) => (n as [string, any][]).map(([t, a]) => `<${t} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('')
  const svg = (n: any, c: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner(n)}</svg>`
  return <><input type="search" placeholder="Find an icon" aria-label="Find an icon" value={q} onChange={x => setQ(x.target.value)} />
    {q ? <div className="shapes">{hits.map(([n, d]) => <button key={n} aria-label={n} title={n} onClick={() => { e.addSvg(svg(d, brand.colors[0]), n, 2); close() }}><span dangerouslySetInnerHTML={{ __html: svg(d, 'currentColor') }} /></button>)}{icons && !hits.length && <p className="empty">No icon for “{q}”.</p>}</div>
      : <div className="shapes">{SHAPES.map(([n, d]) => <button key={n} aria-label={n} title={n} onClick={() => { e.addShape(n, brand.colors[1] ?? '#0B6B4F'); close() }}><svg viewBox="0 0 100 100"><path d={d} /></svg></button>)}</div>}</>
}
const PAIRS: [string, string, string][] = [['Bricolage Grotesque Variable', 'Inter Variable', 'Studio opening'], ['DM Serif Display', 'Outfit Variable', 'Slow mornings'], ['Bebas Neue', 'Space Grotesk Variable', 'FINAL ROUND'], ['Caveat Variable', 'Lora Variable', 'With love'], ['Syne Variable', 'Inter Variable', 'After dark'], ['Pacifico', 'Outfit Variable', 'Beach club']]
export function TextPanel({ e, close }: P) {
  const { brand } = useApp(), add = (t: string, s: number, o: any) => { e.addText(t, s, { fill: brand.colors[0], ...o }); close() }
  return <><div className="stack"><button style={{ font: `700 26px "${brand.heading}"` }} onClick={() => add('Your headline', 1.2, { fontFamily: brand.heading, fontWeight: 700 })}>Headline</button><button style={{ font: `600 18px "${brand.heading}"` }} onClick={() => add('A clear subheading', 0.6, { fontFamily: brand.heading, fontWeight: 600 })}>Subheading</button><button style={{ font: `400 14px "${brand.body}"` }} onClick={() => add('Say it in a sentence or two.', 0.36, { fontFamily: brand.body })}>Body</button></div>
    <div className="pairs">{PAIRS.map(([a, b, t]) => <button key={a} onClick={async () => { await e.addText(t, 1.3, { fontFamily: a, fontWeight: a.includes('Variable') ? 700 : 400, fill: brand.colors[0] }); const h = e.active!; const s = await e.addText('Add a line of detail', 0.4, { fontFamily: b, fill: brand.colors[0] }); s.set({ top: h.top + h.getScaledHeight() + e.unit * 0.2 }); s.setCoords(); e.commit(); e.select([h, s]); close() }}><b style={{ fontFamily: a }}>{t}</b><span style={{ fontFamily: b }}>{label(b)}</span></button>)}</div></>
}
/** Previews come from the photo's own host. Openverse's thumbnail service answers apps with a human check, so it cannot be used. */
const preview = (p: any): string => p.url.replace(/^(https:\/\/live\.staticflickr\.com\/.+)_b\.jpg$/, '$1_n.jpg').replace(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/(\w\/\w\w)\/([^/]+\.(?:jpe?g|png))$/i, '$1/thumb/$2/$3/250px-$3')
export function Photos({ e, close }: P) {
  const { toast } = useApp(), [q, setQ] = useState(''), [res, setRes] = useState<any[] | null>(null), [busy, setBusy] = useState(false)
  const search = async () => { if (!q.trim()) return setRes(null); setBusy(true); try { const r = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license=cc0,pdm&page_size=20&mature=false`); if (!r.ok) throw 0; setRes((await r.json()).results) } catch { toast(navigator.onLine ? 'Photo search is busy. Try again in a minute.' : 'Photo search needs the internet.') } setBusy(false) }
  const use = async (p: any) => { setBusy(true); try { let b: Blob | undefined; for (const u of [p.url, `https://api.openverse.org/v1/images/${p.id}/thumb/?full_size=true`, p.thumbnail]) { try { const r = await fetch(u); if (r.ok) { b = await r.blob(); if (b.type.startsWith('image/')) break; b = undefined } } catch {} } if (!b) throw 0; await e.addImage(b, { name: (p.title || 'Photo').slice(0, 40) }); close() } catch { toast('That photo could not be loaded.') } setBusy(false) }
  return <><button className="big" onClick={async () => { for (const f of await pick('image/*,video/*', true)) try { await e.addFile(f) } catch (y: any) { toast(isVideo(f) && y?.message ? y.message : `${f.name} could not be opened.`) } close() }}>Upload photo or video</button>
    <form onSubmit={x => { x.preventDefault(); search() }}><input type="search" enterKeyHint="search" placeholder="Search free photos" aria-label="Search free photos" value={q} onChange={x => setQ(x.target.value)} /></form>
    {!res && <><h3>Frames</h3><div className="shapes">{FRAMES.map(([n, r, k, d]) => <button key={n} aria-label={n + ' frame'} title={n} onClick={() => { e.addFrame(n, r, k); close() }}><svg viewBox="0 0 100 100"><path d={d} /></svg></button>)}</div></>}
    <div className={'photos' + (busy ? ' busy' : '')}>{res?.map(p => <button key={p.id} disabled={busy} aria-label={p.title} onClick={() => use(p)}><img crossOrigin="anonymous" src={preview(p)} alt="" loading="lazy" onError={x => { const i = x.currentTarget; if (i.src !== p.url) i.src = p.url; else i.parentElement!.style.display = 'none' }} /></button>)}</div>{res?.length === 0 && <p className="empty">No photos found.</p>}{res && res.length > 0 && <p className="hint">Public domain, via Openverse</p>}</>
}
export function DataPanel({ e, close }: P) {
  const { brand, toast } = useApp(), [url, setUrl] = useState(''), rows: [string, number][] = [['Spring', 24], ['Summer', 38], ['Autumn', 31], ['Winter', 46]]
  return <><div className="shapes words">{(['bar', 'line', 'pie', 'donut', 'table'] as ChartKind[]).map(k => <button key={k} onClick={() => { e.chart({ kind: k, rows, colors: [brand.colors[1], brand.colors[2], '#E5573F', '#5B7CFA', '#9A7BD1'].filter(Boolean) }); close() }}>{k[0].toUpperCase() + k.slice(1)}</button>)}</div>
    <form className="inline" onSubmit={x => { x.preventDefault(); if (url.trim()) e.qr(url.trim()).then(close, () => toast('That link is too long for a QR code.')) }}><input placeholder="Link for a QR code" aria-label="Link for a QR code" value={url} onChange={x => setUrl(x.target.value)} /><button disabled={!url.trim()}>Add</button></form></>
}
export function DrawPanel({ e }: P) {
  const { brand } = useApp(), [w, setW] = useState(8), [c, setC] = useState(brand.colors[0]), [m, setM] = useState('pen')
  useEffect(() => { e.draw(true, c, w * (e.unit / 100) * (m === 'marker' ? 4 : 1), m === 'marker') }, [w, c, m]); useEffect(() => () => e.draw(false), [])
  return <><Seg label="Tool" options={['pen', 'marker']} value={m} onPick={setM} /><Slide label="Size" min={2} max={40} value={w} onChange={setW} /><div className="swatches">{[...brand.colors, '#E5573F', '#5B7CFA'].map((k, i) => <button key={i} className={'dot' + (k === c ? ' on' : '')} style={{ background: k }} aria-label={k} onClick={() => setC(k)} />)}<label className="dot any"><input type="color" aria-label="Any colour" value={c} onChange={x => setC(x.target.value)} /></label></div></>
}
export function Layouts({ e, close }: P) {
  const [tag, setTag] = useState('All')
  const use = (t: Template) => { const pages = t.pages.map(p => newPage(refitPage(p, t.w, t.h, e.doc.w, e.doc.h))); const blank = e.objects.length === 0, a = [...e.doc.pages]; a.splice(e.page + (blank ? 0 : 1), blank ? 1 : 0, ...pages); e.setPages(a, e.page + (blank ? 0 : 1)); close() }
  return <><Seg label="Kind" options={TEMPLATE_TAGS} value={tag} onPick={setTag} /><div className="grid small">{TEMPLATES.filter(t => tag === 'All' || t.tag === tag).map(t => <button key={t.id} className="tile" onClick={() => use(t)}><TemplateThumb t={t} /><b>{t.name}</b></button>)}</div></>
}
export function recolour(e: Engine, next: string[]) { const d = e.data; return e.replacePage(swapColors(d, paletteMap(colorsOf(d), next))) }
export function BrandPanel({ e }: P) {
  const { brand, setBrand, toast } = useApp(), [logos, setL] = useState<[string, string][]>([])
  useEffect(() => { Promise.all(brand.logos.map(async id => [id, await assetUrl(id)] as [string, string])).then(setL) }, [brand.logos])
  const codes = [...new Set((brand.rules?.match(/#[0-9a-f]{6}\b/gi) ?? []).map(c => c.toUpperCase()))].slice(0, 6), found = codes.some(c => !brand.colors.some(b => b.toUpperCase() === c)) ? codes : []
  const font = (k: 'heading' | 'body') => <div className="face"><span>{k === 'heading' ? 'Headings' : 'Body'}</span><FontPick name={k === 'heading' ? 'Heading font' : 'Body font'} value={brand[k]} onPick={f => setBrand({ ...brand, [k]: f })} /></div>
  return <><h3>Your colours</h3><div className="swatches">{brand.colors.map((c, i) => <label key={i} className="dot" style={{ background: c }} onContextMenu={x => { x.preventDefault(); if (brand.colors.length > 2) setBrand({ ...brand, colors: brand.colors.filter((_, n) => n !== i) }) }}><input type="color" aria-label={'Brand colour ' + (i + 1)} value={c} onChange={x => setBrand({ ...brand, colors: brand.colors.map((k, n) => n === i ? x.target.value : k) })} /></label>)}<button className="dot add" aria-label="Add a colour" onClick={() => setBrand({ ...brand, colors: [...brand.colors, '#E5573F'] })}>+</button></div>
    {font('heading')}{font('body')}<button className="text" onClick={async () => { for (const f of await pick('.ttf,.otf,.woff,.woff2')) try { await addFont(f.name.replace(/\.\w+$/, ''), await f.arrayBuffer()); setBrand({ ...brand }); toast('Font added') } catch { toast('That font file could not be read.') } }}>Add a font file</button>
    <h3>Logos and pictures</h3><div className="shapes">{logos.map(([id, u]) => <span key={id} className="tilebox"><button aria-label="Add to design" onClick={() => e.addAsset(id, { name: 'Logo' })}><img src={u} alt="" /></button><button className="off" aria-label="Remove from brand" onClick={() => setBrand({ ...brand, logos: brand.logos.filter(x => x !== id) })}><X size={12} /></button></span>)}<button className="add" aria-label="Add logos or pictures" onClick={async () => { const got: string[] = []; for (const f of await pick('image/*', true)) try { got.push((await attach(f))[0].asset!) } catch (x: any) { toast(x.message) } if (got.length) setBrand({ ...brand, logos: [...brand.logos, ...got] }) }}>+</button></div>
    <h3>Guidelines</h3><textarea rows={3} aria-label="Brand guidelines" placeholder="Tone, do’s and don’ts" value={brand.rules ?? ''} onChange={x => setBrand({ ...brand, rules: x.target.value })} onKeyDown={x => x.stopPropagation()} /><div className="inline"><button onClick={async () => { const [f] = await pick('.pdf,.docx,.pptx,.txt,.md'); if (f) try { const t = (await attach(f))[0].text; if (!t) throw new Error(`${f.name} has no text.`); setBrand({ ...brand, rules: [brand.rules?.trim(), t].filter(Boolean).join('\n\n').slice(0, 30000) }); toast('Guidelines added') } catch (x: any) { toast(x.message) } }}>Add a file</button>{found.length > 1 && <button onClick={() => setBrand({ ...brand, colors: found })}>Use its colours</button>}</div>
    <h3>Recolour this page</h3><div className="palettes">{[['Your brand', brand.colors] as [string, string[]], ...PALETTES].map(([n, c]) => <button key={n} onClick={() => recolour(e, c)}><span>{c.map((k, i) => <i key={i} style={{ background: k }} />)}</span>{n}</button>)}</div></>
}
export { parseCsv }
