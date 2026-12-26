import { useEffect, useState } from 'react'
import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, MoreHorizontal, AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignJustify, AlignLeft, AlignRight, AlignStartHorizontal, AlignStartVertical, Bold, Copy, Eye, Grid2x2, Group as GroupI, Italic, Lock, Strikethrough, Trash2, Underline, Ungroup, Unlock } from 'lucide-react'
import { Group, ActiveSelection } from 'fabric'
import { ANIMS, Engine, isImage, isText, type FO } from '../lib/engine'
import { colorsOf } from '../lib/layout'
import { cutout } from '../lib/cutout'
import { getAsset, dehydrate } from '../lib/db'
import { FontPick } from './FontPick'
import { MASKS } from '../lib/frames'
import { filmstrip, MAX_SECONDS } from '../lib/video'
import { lasts, lines } from '../lib/cuts'
import { listen } from '../lib/video'
import type { Clip } from '../lib/types'
import { Btn, Color, Num, pick, Row, Seg, Slide, useApp } from './bits'
const tenth = (n: number) => Math.round(n * 10) / 10 || 0
const isGroup = (o: any): boolean => o instanceof Group
const LOOKS: [string, any][] = [['None', {}], ['Daylight', { brightness: 0.06, contrast: 0.08, saturation: 0.18 }], ['Dusk', { tint: '#5A2A5E', contrast: 0.1 }], ['Film', { contrast: -0.12, saturation: -0.2, noise: 45 }], ['Silver', { grey: true, contrast: 0.18 }], ['Attic', { sepia: true, contrast: -0.05 }], ['Vivid', { saturation: 0.5, contrast: 0.14 }]]
export function Inspector({ e, layersFirst, onResize, onMenu }: { e: Engine; layersFirst?: boolean; onResize: () => void; onMenu: (x: number, y: number) => void }) {
  const { brand } = useApp(), o = e.active as any, many = o instanceof ActiveSelection, sw = [...brand.colors, ...colorsOf(e.data), '#ffffff', '#000000'], done = () => e.commit()
  const [tab, setTab] = useState(layersFirst ? 'layers' : 'design'); useEffect(() => { if (o) setTab('design') }, [o])
  if (!o) return <div className="insp"><Seg label="Panel" options={['design', 'layers']} value={tab} onPick={setTab} />{tab === 'layers' ? <Layers e={e} onMenu={onMenu} /> : <PageSet e={e} sw={sw} onResize={onResize} />}</div>
  const shape = !many && !isText(o) && !isImage(o) && !isGroup(o)
  return <div className="insp">
    <div className="bar"><Btn icon={Copy} label="Duplicate" onClick={() => e.duplicate()} /><Btn icon={e.stuck ? Lock : Unlock} label={e.stuck ? 'Unlock' : 'Lock'} on={e.stuck} onClick={() => e.toggleLock()} />{many ? <Btn icon={GroupI} label="Group" onClick={() => e.group()} /> : isGroup(o) && !o.chart && !o.qr ? <Btn icon={Ungroup} label="Ungroup" onClick={() => e.ungroup()} /> : null}<Btn icon={Trash2} label="Delete" disabled={!!o.locked} onClick={() => e.remove()} /><Btn icon={MoreHorizontal} label="More actions" onClick={x => { const r = x.currentTarget.getBoundingClientRect(); onMenu(r.left, r.bottom + 4) }} /></div>
    {!many && isText(o) && <TextSet key={o.id} e={e} o={o} sw={sw} />}
    {!many && o.caps && <CapSet key={'c' + o.id} e={e} o={o} />}
    {!many && isImage(o) && <PhotoSet key={o.id} e={e} o={o} />}
    {!many && o.chart && <ChartSet key={o.id} e={e} o={o} />}
    {!many && o.qr && <QrSet key={o.id} e={e} o={o} />}
    {shape && <section>{o.fill !== '' && <Color label="Fill" value={o.fill} swatches={sw} onChange={c => e.set({ fill: c }, false)} onDone={done} />}{o.fill !== '' && <Row label="Gradient"><button className="mini" onClick={() => e.gradient(brand.colors[1], brand.colors[2] ?? '#fff', 45)}>Blend</button></Row>}<Color label={o.fill === '' ? 'Colour' : 'Outline'} value={o.stroke} swatches={sw} onChange={c => e.set({ stroke: c, strokeWidth: o.strokeWidth || 3 }, false)} onDone={done} />{!!o.stroke && <Slide label="Thickness" min={0} max={30} value={o.strokeWidth} onChange={v => e.set({ strokeWidth: v }, false)} onDone={done} />}{o.type === 'rect' && <Slide label="Corners" min={0} max={50} value={Math.round((100 * (o.rx ?? 0)) / Math.min(o.width, o.height))} onChange={v => e.set({ rx: (v / 100) * Math.min(o.width, o.height), ry: (v / 100) * Math.min(o.width, o.height) }, false)} onDone={done} />}</section>}
    {isGroup(o) && !many && !o.chart && !o.qr && <section><Color label="Colour all" value={(o.getObjects()[0] as any)?.stroke || (o.getObjects()[0] as any)?.fill} swatches={sw} onChange={c => { const go = (g: Group) => g.getObjects().forEach((k: any) => { if (k instanceof Group) return go(k); if (k.stroke) k.set('stroke', c); if (k.fill && k.fill !== 'none' && k.fill !== 'transparent') k.set('fill', c); k.dirty = true }); go(o); o.set('dirty', true); e.canvas.requestRenderAll(); e.emit() }} onDone={done} /></section>}
    <section><div className="bar tight">{([['left', AlignStartVertical, 'Align left'], ['center', AlignCenterVertical, 'Centre across'], ['right', AlignEndVertical, 'Align right'], ['top', AlignStartHorizontal, 'Align top'], ['middle', AlignCenterHorizontal, 'Centre down'], ['bottom', AlignEndHorizontal, 'Align bottom']] as const).map(([k, I, l]) => <Btn key={k} icon={I} label={l} onClick={() => e.align(k)} />)}{many && <Btn icon={Grid2x2} label="Tidy into a grid" onClick={() => e.align('tidy')} />}</div>
      {!e.stuck && <div className="row size"><span>Position</span><div><Num label="Left" value={tenth(o.getBoundingRect().left)} min={-Infinity} onSet={n => e.placeTo('x', n)} />,<Num label="Top" value={tenth(o.getBoundingRect().top)} min={-Infinity} onSet={n => e.placeTo('y', n)} /></div></div>}
      {!many && !isText(o) && !o.locked && <div className="row size"><span>Size</span><div><Num label="Width" value={Math.round(o.getScaledWidth())} min={1} onSet={n => e.sizeTo('w', n, !shape)} />×<Num label="Height" value={Math.round(o.getScaledHeight())} min={1} onSet={n => e.sizeTo('h', n, !shape)} /></div></div>}
      {!many && !o.locked && <div className="row size"><span>Rotate</span><div><Num label="Degrees" value={tenth(o.angle)} min={-Infinity} onSet={n => e.turnTo(n)} /></div></div>}
      <div className="row size"><span>Order</span><div className="bar tight">{([['front', ArrowUpToLine, 'Bring to front'], ['up', ArrowUp, 'Bring forward'], ['down', ArrowDown, 'Send backward'], ['back', ArrowDownToLine, 'Send to back']] as const).map(([k, I, l]) => <Btn key={k} icon={I} label={l} onClick={() => e.order(k)} />)}</div></div>
      <Slide label="Opacity" min={0} max={100} value={Math.round((many ? e.selection[0]?.opacity ?? 1 : o.opacity) * 100)} onChange={v => e.set({ opacity: v / 100 }, false)} onDone={done} />
      <label className="row"><span>Motion</span><select value={(many ? e.selection[0]?.anim : o.anim) ?? 'none'} onChange={x => e.set({ anim: x.target.value })}>{ANIMS.map(a => <option key={a} value={a}>{a[0].toUpperCase() + a.slice(1)}</option>)}</select></label></section>
  </div>
}
function PageSet({ e, sw, onResize }: { e: Engine; sw: string[]; onResize: () => void }) {
  const { brand, toast } = useApp(), page = e.doc.pages[e.page], m = e.doc.music
  return <><section><Row label="Size"><button className="mini" title="Resize design" onClick={onResize}>{e.doc.w} × {e.doc.h}</button></Row><Color label="Background" value={e.canvas?.backgroundColor} swatches={sw} onChange={c => e.background(c, false)} onDone={() => e.commit()} /><Row label="Gradient"><button className="mini" onClick={() => e.gradient(brand.colors[1], brand.colors[2] ?? '#fff')}>Blend</button></Row></section>
    <section><Row label="Seconds"><Num label="Seconds on screen" value={Math.round(page.seconds * 10) / 10} min={0.5} onSet={n => e.setSeconds(Math.min(MAX_SECONDS, n))} /></Row><Row label="Motion"><button className="mini" onClick={() => { e.objects.forEach(o => { if (o.getScaledWidth() < e.doc.w * 0.98 || o.getScaledHeight() < e.doc.h * 0.98) o.set({ anim: 'rise' }) }); e.commit() }}>Animate page</button></Row></section>
    <section>{m ? <><Slide label="Music" min={0} max={100} value={Math.round(m.volume * 100)} onChange={v => e.setMusic({ ...m, volume: v / 100 }, false)} onDone={() => e.setMusic(e.doc.music)} /><Row label={m.name}><button className="mini" onClick={() => e.setMusic()}>Remove</button></Row></> : <Row label="Music"><button className="mini" onClick={async () => { const [f] = await pick('audio/*,.mp3,.m4a,.wav,.ogg,.flac'); if (f) e.addMusic(f).catch(x => toast(x?.message ?? 'This sound file could not be read.')) }}>Add</button></Row>}</section></>
}
function TextSet({ e, o, sw }: { e: Engine; o: any; sw: string[] }) {
  const done = () => e.commit(), bold = Number(o.fontWeight) >= 600 || o.fontWeight === 'bold', size = Math.round(o.fontSize * o.scaleY)
  return <><section>{o.curve ? <textarea aria-label="Text" rows={2} defaultValue={o.text} onBlur={x => { o.set({ text: x.target.value || ' ' }); e.curve(o, o.curve) }} /> : null}
    <FontPick name="Font" value={o.fontFamily} onPick={f => e.setFont(f)} />
    <Row label="Size"><Num label="Size" value={size} min={1} onSet={n => e.set({ fontSize: n })} /></Row>
    <div className="bar tight"><Btn icon={Bold} label="Bold" on={bold} onClick={() => e.set({ fontWeight: bold ? 400 : 700 })} /><Btn icon={Italic} label="Italic" on={o.fontStyle === 'italic'} onClick={() => e.set({ fontStyle: o.fontStyle === 'italic' ? 'normal' : 'italic' })} /><Btn icon={Underline} label="Underline" on={o.underline} onClick={() => e.set({ underline: !o.underline })} /><Btn icon={Strikethrough} label="Strike through" on={o.linethrough} onClick={() => e.set({ linethrough: !o.linethrough })} />{([['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight], ['justify', AlignJustify]] as const).map(([k, I]) => <Btn key={k} icon={I} label={'Text ' + k} on={o.textAlign === k} onClick={() => e.set({ textAlign: k })} />)}</div>
    <Color label="Colour" value={o.look?.base ?? o.fill} swatches={sw} onChange={c => { e.set({ fill: c, look: { ...o.look, base: undefined } }, false) }} onDone={() => (o.look?.fx && o.look.fx !== 'none' ? e.effect(o.look.fx) : done())} />
    <Slide label="Letters" min={-100} max={500} value={o.charSpacing} onChange={v => e.set({ charSpacing: v }, false)} onDone={done} /><Slide label="Lines" min={0.7} max={2.2} step={0.02} value={o.lineHeight} onChange={v => e.set({ lineHeight: v }, false)} onDone={done} /></section>
    <section><label className="row"><span>Effect</span><select value={o.look?.fx ?? 'none'} onChange={x => e.effect(x.target.value)}>{['none', 'lift', 'offset', 'outline', 'sticker', 'glow', 'marker'].map(k => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}</select></label><CurveSlide e={e} o={o} /></section></>
}
function CurveSlide({ e, o }: { e: Engine; o: any }) { const [v, set] = useState(o.curve ?? 0); useEffect(() => set(o.curve ?? 0), [o.curve]); return <Slide label="Curve" min={-100} max={100} step={5} value={v} onChange={set} onDone={() => { if (v !== (o.curve ?? 0)) e.curve(o, v) }} /> }
function PhotoSet({ e, o }: { e: Engine; o: any }) {
  const { toast } = useApp(), [busy, setBusy] = useState(false), t = o.look?.tune ?? {}, done = () => e.commit()
  const cut = async () => { setBusy(true); try { const id = dehydrate(`"${o.getSrc()}"`).match(/asset:([a-z0-9]+)/)?.[1], b = id && (await getAsset(id)); if (!b) throw new Error('This picture could not be read'); const done = await cutout(b, s => toast(s, true)), home = e.doc.pages.findIndex(p => JSON.parse(p.json).objects.some((x: any) => x.id === o.id)); if (home < 0) throw new Error('gone')
    // The person may have changed page or undone something meanwhile, so find the live picture again.
    await e.goto(home); await e.replaceImage(e.objects.find(x => x.id === o.id) as any, done, true); toast('Background removed') } catch (x: any) { console.error(x); toast(navigator.onLine ? 'The background could not be removed.' : 'The first cut-out needs the internet.') } setBusy(false) }
  const S = (k: string, l: string, min: number, max: number, step = 0.02) => <Slide label={l} min={min} max={max} step={step} value={t[k] ?? 0} onChange={v => e.filter(o, { ...t, [k]: v }, false)} onDone={done} />
  const shape = <label className="row"><span>Frame</span><select value={o.look?.mask ?? 'none'} onChange={x => e.mask(o, x.target.value)}>{MASKS.map(k => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}</select></label>
  if (o.look?.empty) return <><section><button className="big" disabled={!!o.locked} onClick={() => e.onFill?.()}>Add photo or video</button></section><section>{shape}</section></>
  return <>{o.clip ? o.clip.sound && <section><Slide label="Volume" min={0} max={100} value={Math.round(o.clip.volume * 100)} onChange={v => e.setVolume(o, v / 100, false)} onDone={done} /></section> : <section><button className="big" disabled={busy} onClick={cut}>{busy ? 'Working' : 'Remove background'}</button><button className="text" onClick={async () => { const [f] = await pick('image/*'); if (f) e.replaceImage(o, f).catch(() => toast('That file could not be opened.')) }}>Swap picture</button></section>}
    <section><Row label="Crop"><button className="mini" disabled={!!o.locked} onClick={() => e.onCrop?.()}>Crop</button></Row>
      {shape}{e.doc.pages.length === 1 && (Math.abs(o.getBoundingRect().width - e.doc.w) > 1 || Math.abs(o.getBoundingRect().height - e.doc.h) > 1) && <button className="mini" onClick={() => e.fitPage()}>Fit page to {o.clip ? 'video' : 'picture'}</button>}</section>
    <section><label className="row"><span>Look</span><select value={LOOKS.find(l => JSON.stringify(l[1]) === JSON.stringify(t))?.[0] ?? 'Custom'} onChange={x => e.filter(o, LOOKS.find(l => l[0] === x.target.value)?.[1] ?? t)}>{LOOKS.map(l => <option key={l[0]}>{l[0]}</option>)}<option disabled>Custom</option></select></label><details><summary>Adjust</summary>{S('brightness', 'Light', -0.6, 0.6)}{S('contrast', 'Contrast', -0.6, 0.6)}{S('saturation', 'Colour', -1, 1)}{S('hue', 'Hue', -1, 1)}{S('blur', 'Blur', 0, 1)}{S('noise', 'Grain', 0, 200, 5)}{S('pixelate', 'Pixels', 0, 60, 2)}</details></section></>
}
/** The wording of captions, line by line. Clearing a line removes it. */
function CapSet({ e, o }: { e: Engine; o: any }) {
  const film = e.clips().find(x => x.clip.src === o.caps.src); if (!film) return null
  const list = lines(o.caps.words, film.clip), save = (l: { a: number; b: number }, t: string) => { const rest = o.caps.words.filter((w: any) => { const m = (w.a + w.b) / 2; return m < l.a || m >= l.b }); e.caption(film, [...rest, ...(t.trim() ? [{ a: l.a, b: l.b, t: t.trim().includes(' ') ? t.trim() : ' ' + t.trim() }] : [])].sort((x, y) => x.a - y.a)).catch(() => {}) }
  return <section><div className="caps">{list.map((l, i) => <input key={l.a + l.t} aria-label={'Caption ' + (i + 1)} defaultValue={l.t} onBlur={x => { if (x.target.value !== l.t) save(l, x.target.value) }} onKeyDown={x => { x.stopPropagation(); if (x.key === 'Enter') x.currentTarget.blur() }} />)}</div></section>
}
function ChartSet({ e, o }: { e: Engine; o: any }) {
  const [v, set] = useState(o.chart.rows.map((r: any) => r.join(', ')).join('\n')), go = (x: any = {}) => { const rows = v.split('\n').filter((l: string) => l.trim()).map((l: string) => { const i = l.lastIndexOf(','); return [l.slice(0, i < 0 ? undefined : i).trim(), i < 0 ? 0 : parseFloat(l.slice(i + 1)) || 0] }); if (rows.length && JSON.stringify({ ...o.chart, rows, ...x }) !== JSON.stringify(o.chart)) e.chart({ ...o.chart, rows, ...x }, o) }
  return <section><textarea aria-label="Chart data, one name and number per line" rows={6} value={v} onChange={x => set(x.target.value)} onBlur={() => go()} /><label className="row"><span>Type</span><select value={o.chart.kind} onChange={x => go({ kind: x.target.value })}>{['bar', 'line', 'pie', 'donut', 'table'].map(k => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}</select></label></section>
}
function QrSet({ e, o }: { e: Engine; o: any }) { return <section><input aria-label="QR link" defaultValue={o.qr} onBlur={x => { const v = x.target.value.trim(); if (v && v !== o.qr) e.qr(v, undefined, o) }} /></section> }
export function Layers({ e, onMenu }: { e: Engine; onMenu: (x: number, y: number) => void }) {
  const [drag, setDrag] = useState<FO | null>(null), list = [...e.objects].reverse(), n = list.length
  if (!n) return <p className="empty">Nothing on this page yet.</p>
  return <ul className="layers">{list.map((o, i) => <li key={o.id ?? i} onContextMenu={x => { x.preventDefault(); if (o.visible) { e.select([o]); onMenu(x.clientX, x.clientY) } }} draggable onDragStart={() => setDrag(o)} onDragOver={x => x.preventDefault()} onDrop={() => { if (drag) e.moveLayer(drag, n - 1 - i) }}><button className="name" onClick={() => o.visible && e.select([o])}>{isText(o) ? o.text.replace(/\n/g, ' ').slice(0, 30) : o.name ?? (o.type === 'image' ? 'Photo' : 'Shape')}</button><button className={'eye' + (o.visible ? '' : ' off')} aria-label={o.visible ? 'Hide' : 'Show'} onClick={() => { o.set({ visible: !o.visible }); e.commit() }}><Eye size={15} /></button></li>)}</ul>
}
