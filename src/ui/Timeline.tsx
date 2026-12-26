import { useEffect, useRef, useState } from 'react'
import { AudioLines, Captions, Pause, Play, RotateCcw, Scissors, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import type { Engine } from '../lib/engine'
import type { Clip } from '../lib/types'
import { parts as partsOf, toPage, toSource, type Span } from '../lib/cuts'
import { filmstrip, listen, MAX_SECONDS } from '../lib/video'
import { Btn, useApp } from './bits'
const clock = (t: number) => { const d = Math.round(t * 10); return `${Math.floor(d / 600)}:${String(Math.floor(d / 10) % 60).padStart(2, '0')}.${d % 10}` }, sum = (p: Span[]) => p.reduce((n, [a, b]) => n + b - a, 0), TALL = 52
/** The video laid out left to right. Drag the line to move through it, split it, drop a part, pull an edge to trim. */
export function Timeline({ e, o, onCaptions }: { e: Engine; o: any; onCaptions: () => void }) {
  const { toast } = useApp(), c = o.clip as Clip, track = useRef<HTMLDivElement>(null), [wide, setWide] = useState(0), [zoom, setZoom] = useState(1), [head, setHead] = useState(0), [pick, setPick] = useState(0), [busy, setBusy] = useState('')
  const [drag, setDrag] = useState<{ i: number; a: number; b: number } | null>(null), list = partsOf(c), total = sum(list), px = (wide * zoom) / total || 1, sel = Math.min(pick, list.length - 1), key = JSON.stringify([c.src, c.start, c.end, c.cuts, c.marks])
  const n = Math.min(40, Math.max(12, Math.ceil(c.length / 2))), [pics, setPics] = useState<string[]>([]), thumb = Math.max(28, (TALL * c.w) / c.h)
  useEffect(() => { let on = true; setPics([]); filmstrip(c, n, (i, u) => on && setPics(p => { const q = [...p]; q[i] = u; return q }), () => on).catch(() => {}); return () => { on = false } }, [c.src])
  useEffect(() => { const t = track.current!.parentElement!, r = new ResizeObserver(() => setWide(t.clientWidth - 32)); r.observe(t); return () => r.disconnect() }, [])
  // After an edit or an undo the picture goes back to the start of the video, so show the moment under the line again.
  useEffect(() => { const t = Math.min(head, total); setHead(t); if (t > 0 && !e.playing) e.peek(o, toSource(c, t)).catch(() => {}) }, [key, o])
  const ran = useRef(false); useEffect(() => { if (!e.playing) { if (ran.current && e.clock(o) === null) setHead(0); ran.current = false; return } ran.current = true; let f = 0; const go = () => { const t = e.clock(o); if (t === null) return; setHead(toPage(c, t)); f = requestAnimationFrame(go) }; go(); return () => cancelAnimationFrame(f) }, [e.playing, key, o])
  useEffect(() => { const s = track.current!.parentElement!, x = head * px + 16; if (zoom > 1 && (x < s.scrollLeft + 24 || x > s.scrollLeft + s.clientWidth - 24)) s.scrollLeft = x - s.clientWidth / 3 }, [head, zoom])
  const fail = (x: any) => { console.error(x); toast(x?.message ?? 'That did not work.') }, work = async (name: string, f: () => Promise<any>) => { setBusy(name); try { await f() } catch (x) { fail(x) } setBusy('') }
  const show = (t: number) => { t = Math.max(0, Math.min(total, t)); setHead(t); e.peek(o, toSource(c, t)).catch(() => {}) }
  // An edit takes a moment to land. Whatever is asked for next waits for it, so quick clicks never undo each other.
  const job = useRef<Promise<any>>(Promise.resolve()), waiting = useRef(0)
  const put = (list: Span[]) => { waiting.current++; return (job.current = e.setParts(o, list).catch(fail).then(() => new Promise(r => setTimeout(r))).finally(() => waiting.current--)) }
  const start = () => { e.play(o, head > total - 0.15 ? 0 : head).catch(() => toast('This video could not be played.')) }
  const after = (k: 'start' | 'drop' | 'split') => { if (!waiting.current) return void live.current[k](); waiting.current++; job.current = job.current.then(() => { waiting.current--; return live.current[k]() }) }, play = () => e.playing ? e.halt() : after('start')
  const split = () => {
    e.halt(); let at = 0; const i = list.findIndex(([a, b]) => { const hit = head > at + 0.1 && head < at + b - a - 0.1; at += b - a; return hit }); if (i < 0) return toast('Move the line to where you want to split.')
    const t = toSource(c, head), [a, b] = list[i]; setPick(i + 1); return put([...list.slice(0, i), [a, t], [t, b], ...list.slice(i + 1)])
  }
  const drop = () => { if (list.length < 2) return; e.halt(); setHead(sum(list.slice(0, sel))); setPick(Math.max(0, sel - 1)); return put(list.filter((_, i) => i !== sel)) }
  const pauses = () => work('pauses', async () => { e.halt(); const s = await e.cutPauses(o); toast(s > 0.05 ? `${s.toFixed(1)} seconds of pauses removed` : 'No pauses found') })
  const said = e.objects.find(x => x.caps?.src === c.src), captions = () => said ? (e.select([said]), onCaptions()) : work('Listening', async () => { const j = listen(c.src); j.hear.add(setBusy); try { await e.caption(o) } finally { j.hear.delete(setBusy) } })
  // Pulling an edge brings back what was cut there, up to the next part.
  const pull = (side: 'a' | 'b', d: number, from = drag ?? { i: sel, a: list[sel][0], b: list[sel][1] }) => {
    const { i } = from, room = MAX_SECONDS - total + list[i][1] - list[i][0], a = side === 'a' ? Math.min(Math.max(from.a + d, list[i - 1]?.[1] ?? 0, from.b - room), from.b - 0.2) : from.a, b = side === 'b' ? Math.max(Math.min(from.b + d, list[i + 1]?.[0] ?? c.length, from.a + room), from.a + 0.2) : from.b
    setDrag({ i, a, b }); e.peek(o, side === 'a' ? a : Math.max(a, b - 0.05)).catch(() => {})
  }
  const done = () => { if (!drag) return; const { i, a, b } = drag; if (a !== list[i][0] || b !== list[i][1]) { setHead(sum(list.slice(0, i)) + (b !== list[i][1] ? Math.max(0, b - a - 0.05) : 0)); put(list.map((p, k) => (k === i ? [a, b] : p) as Span)).finally(() => setDrag(d => (d === drag ? null : d))) } else setDrag(null) }
  const grip = (side: 'a' | 'b') => { let x0 = 0, was: any; return <i className={'grip ' + side} role="slider" tabIndex={0} aria-label={side === 'a' ? 'Start' : 'End'} aria-valuemin={0} aria-valuemax={c.length} aria-valuenow={+(side === 'a' ? drag?.a ?? list[sel][0] : drag?.b ?? list[sel][1]).toFixed(2)}
    onPointerDown={x => { x.stopPropagation(); x.preventDefault(); x.currentTarget.focus(); e.halt(); x0 = x.clientX; was = { i: sel, a: list[sel][0], b: list[sel][1] }; const el = x.currentTarget, move = (y: PointerEvent) => live.current.pull(side, (y.clientX - x0) / px, was), up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); live.current.done() }; el.setPointerCapture(x.pointerId); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up) }}
    onKeyDown={x => { const d = x.key === 'ArrowLeft' ? -0.1 : x.key === 'ArrowRight' ? 0.1 : 0; if (d) { x.preventDefault(); x.stopPropagation(); pull(side, d) } }} onKeyUp={done} onBlur={done} /> }
  const live = useRef({ pull, done, play, split, start, drop }); live.current = { pull, done, play, split, start, drop }
  useEffect(() => { const k = (x: KeyboardEvent) => { if (x.metaKey || x.ctrlKey || x.altKey || /INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY/.test((x.target as HTMLElement).tagName) || (e.active as any)?.isEditing || document.querySelector('dialog[open],.present')) return; if (x.key === ' ') { x.preventDefault(); live.current.play() } else if (x.key.toLowerCase() === 's') after('split') }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  const to = (x: React.PointerEvent) => (x.clientX - track.current!.getBoundingClientRect().left) / px, whole = Math.min(c.length, MAX_SECONDS), shorter = total < whole - 0.05; let left = 0
  return <section className="tl" aria-label="Video timeline">
    <div className="tools"><Btn icon={e.playing ? Pause : Play} label={e.playing ? 'Pause' : 'Play'} onClick={play} /><span className="time"><b>{clock(head)}</b> / {clock(total)}</span>
      <button onClick={() => after('split')} title="Split (S)"><Scissors size={17} />Split</button><button onClick={() => after('drop')} disabled={list.length < 2} aria-label="Delete part"><Trash2 size={17} />Delete</button><span className="gap" />
      {c.sound && <button onClick={pauses} aria-label="Remove pauses" disabled={!!busy}><AudioLines size={17} />{busy === 'pauses' ? 'Working' : <span><em>Remove </em>pauses</span>}</button>}{c.sound && <button onClick={captions} disabled={!!busy}><Captions size={17} />{busy && busy !== 'pauses' ? busy : 'Captions'}</button>}
      {shorter && <button onClick={() => { e.halt(); setPick(0); put([[0, whole]]) }}><RotateCcw size={17} />Restore</button>}
      {c.length > 20 && <><Btn icon={ZoomOut} label="Zoom timeline out" disabled={zoom <= 1} onClick={() => setZoom(zoom / 2)} /><Btn icon={ZoomIn} label="Zoom timeline in" disabled={zoom >= 32} onClick={() => setZoom(zoom * 2)} /></>}</div>
    <div className="scroll"><div className="track" ref={track} style={{ width: wide * zoom || '100%' }} role="slider" tabIndex={0} aria-label="Position" aria-valuemin={0} aria-valuemax={+total.toFixed(1)} aria-valuenow={+head.toFixed(1)} aria-valuetext={clock(head)}
      onPointerDown={x => { x.currentTarget.setPointerCapture(x.pointerId); const t = to(x); let at = 0; const i = list.findIndex(([a, b]) => t < (at += b - a)); setPick(i < 0 ? list.length - 1 : i); if (e.active !== o) e.select([o]); show(t) }} onPointerMove={x => { if (x.currentTarget.hasPointerCapture(x.pointerId)) show(to(x)) }}
      onKeyDown={x => { const d = x.key === 'ArrowLeft' ? -0.1 : x.key === 'ArrowRight' ? 0.1 : 0; if (d) { x.preventDefault(); x.stopPropagation(); show(head + d) } else if (/^(Delete|Backspace)$/.test(x.key) && list.length > 1) { x.preventDefault(); x.stopPropagation(); after('drop') } }}>
      {list.map(([a, b], i) => { const at = left; left += b - a; const d = drag?.i === i ? drag : { a, b }, w = (d.b - d.a) * px
        return <div key={i} className={'part' + (i === sel ? ' on' : '')} style={{ left: (at + d.a - a) * px, width: w }}><div>{Array.from({ length: Math.min(400, Math.ceil(w / thumb)) }, (_, k) => { const u = pics[Math.min(n - 1, Math.floor(((d.a + ((k + 0.5) * thumb) / px) / c.length) * n))]; return u ? <img key={k} src={u} alt="" draggable={false} style={{ width: thumb }} /> : <i key={k} style={{ width: thumb }} /> })}</div>{i === sel && <>{grip('a')}{grip('b')}</>}</div> })}
      {!drag && <i className="needle" style={{ left: head * px }} />}</div></div>
  </section>
}
