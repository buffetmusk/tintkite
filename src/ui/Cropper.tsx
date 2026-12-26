import { useEffect, useRef, useState } from 'react'
import type { Engine } from '../lib/engine'
import { pull, shaped, type Area } from '../lib/crop'
import { Num } from './bits'
const SHAPES: [string, number | null][] = [['Free', null], ['Original', 0], ['1:1', 1], ['4:5', 0.8], ['9:16', 0.5625], ['3:2', 1.5], ['16:9', 16 / 9]]
/** The whole picture, with a box to pull over the part to keep. */
export function Cropper({ e, o, onClose }: { e: Engine; o: any; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), room = useRef<HTMLDivElement>(null), pic = useRef<HTMLCanvasElement>(null), { width: W, height: H } = o.getOriginalSize() as { width: number; height: number }
  const mirror = (b: Area): Area => ({ ...b, x: o.flipX ? W - b.x - b.w : b.x, y: o.flipY ? H - b.y - b.h : b.y }), [box, setBox] = useState<Area>(() => mirror({ x: o.cropX, y: o.cropY, w: o.width, h: o.height })), [shape, setShape] = useState('Free'), [k, setK] = useState(0), ratio = shape === 'Original' ? W / H : SHAPES.find(s => s[0] === shape)![1]
  useEffect(() => {
    const d = ref.current!, c = pic.current!, z = Math.min(1, 1800 / Math.max(W, H)); d.showModal(); c.width = Math.round(W * z); c.height = Math.round(H * z); const g = c.getContext('2d')!; if (o.flipX) { g.translate(c.width, 0); g.scale(-1, 1) } if (o.flipY) { g.translate(0, c.height); g.scale(1, -1) } g.drawImage(o.getElement(), 0, 0, c.width, c.height)
    const r = new ResizeObserver(() => setK(Math.min((room.current!.clientWidth - 48) / W, (room.current!.clientHeight - 48) / H))); r.observe(room.current!); return () => r.disconnect()
  }, [])
  const done = () => { e.cropTo(o, mirror(box)); onClose() }, size = (s: 'w' | 'h', n: number) => { const lock = ratio ?? 0, w = s === 'w' ? n : lock ? n * lock : box.w, h = s === 'h' ? n : lock ? n / lock : box.h, f = Math.min(1, lock ? Math.min(W / w, H / h) : 1), a = Math.min(W, w * f), b = Math.min(H, h * f); setBox({ w: a, h: b, x: Math.min(Math.max(0, box.x + (box.w - a) / 2), W - a), y: Math.min(Math.max(0, box.y + (box.h - b) / 2), H - b) }) }
  const grab = (x: React.PointerEvent) => { const g = (x.target as HTMLElement).dataset.grip; if (!g) return; x.preventDefault(); const at = [x.clientX, x.clientY], was = box, el = x.currentTarget as HTMLElement, move = (y: PointerEvent) => setBox(pull(was, g, (y.clientX - at[0]) / k, (y.clientY - at[1]) / k, W, H, ratio)), up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up) }; el.setPointerCapture(x.pointerId); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up) }
  return <dialog className="cropper" ref={ref} aria-label="Crop" onClose={onClose}>
    <div className="room" ref={room}><div className="whole" style={{ width: W * k, height: H * k }} onPointerDown={grab}><canvas ref={pic} />
      <div className="keep" data-grip="move" tabIndex={0} role="group" aria-label="Crop box. Arrow keys move it." style={{ left: box.x * k, top: box.y * k, width: box.w * k, height: box.h * k }} onKeyDown={x => { const s = x.shiftKey ? 10 : 1, d = ({ ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] } as Record<string, number[]>)[x.key]; if (d) { x.preventDefault(); setBox(pull(box, 'move', d[0], d[1], W, H, ratio)) } else if (x.key === 'Enter') done() }}>
        {['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'].map(g => <i key={g} data-grip={g} className={'g-' + g} />)}</div></div></div>
    <footer><div className="seg" role="group" aria-label="Shape">{SHAPES.map(([n, r]) => <button key={n} aria-pressed={n === shape} onClick={() => { setShape(n); if (r !== null) setBox(shaped(box, r || W / H, W, H)) }}>{n}</button>)}</div>
      <div className="px"><Num label="Crop width" value={Math.round(box.w)} min={1} onSet={n => size('w', n)} />×<Num label="Crop height" value={Math.round(box.h)} min={1} onSet={n => size('h', n)} /></div>
      <span className="gap" /><button className="text" onClick={() => { setShape('Free'); setBox({ x: 0, y: 0, w: W, h: H }) }}>Reset</button><button className="quiet" onClick={onClose}>Cancel</button><button className="primary" onClick={done}>Done</button></footer>
  </dialog>
}
