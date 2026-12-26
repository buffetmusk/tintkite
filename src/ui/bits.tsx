import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { toHex } from '../lib/layout'
import type { Brand } from '../lib/types'
import { android } from '../lib/platform'
export const Ctx = createContext<{ toast: (s: string, sticky?: boolean) => void; brand: Brand; setBrand: (b: Brand) => void }>(null as any)
export const useApp = () => useContext(Ctx)
export function Btn({ icon: I, label, on, ...p }: { icon: any; label: string; on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) { return <button type="button" className={'ib' + (on ? ' on' : '')} aria-label={label} title={label} aria-pressed={on} {...p}><I size={18} strokeWidth={1.75} /></button> }
export function Row({ label, children }: { label: string; children: ReactNode }) { return <div className="row"><span>{label}</span><div>{children}</div></div> }
export function Slide({ label, value, min, max, step = 1, onChange, onDone }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void; onDone?: () => void }) {
  return <label className="row"><span>{label}</span><input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} onPointerUp={onDone} onKeyUp={onDone} onBlur={onDone} /></label>
}
export function Num({ label, value, onSet, min = 0 }: { label: string; value: number; onSet: (n: number) => void; min?: number }) {
  const [v, set] = useState(String(value)); useEffect(() => set(String(value)), [value])
  const go = () => { const n = parseFloat(v); if (Number.isFinite(n) && n >= min) { if (n !== value) onSet(n) } else set(String(value)) }
  return <input className="num" aria-label={label} title={label} inputMode="decimal" value={v} onChange={e => set(e.target.value)} onBlur={go} onKeyDown={e => { if (e.key === 'Enter') (e.target as any).blur(); const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0, was = parseFloat(v); if (d && Number.isFinite(was)) { e.preventDefault(); const n = Math.max(min, Math.round((was + d * (e.shiftKey ? 10 : 1)) * 10) / 10); set(String(n)); if (n !== value) onSet(n) } e.stopPropagation() }} />
}
export function Color({ label, value, swatches, onChange, onDone }: { label: string; value: any; swatches: string[]; onChange: (c: string) => void; onDone: () => void }) {
  const hex = toHex(value), [open, set] = useState(false)
  return <div className="color"><button type="button" className="row" onClick={() => set(!open)} aria-expanded={open}><span>{label}</span><i className={'dot' + (hex ? '' : ' none')} style={{ background: hex || (value?.colorStops ? `linear-gradient(${value.colorStops.map((s: any) => s.color).join()})` : undefined) }} /></button>
    {open && <div className="swatches">{[...new Set(swatches)].slice(0, 15).map(c => <button key={c} type="button" className="dot" aria-label={c} title={c} style={{ background: c }} onClick={() => { onChange(c); onDone() }} />)}
      <label className="dot any" title="Any colour"><input type="color" aria-label="Any colour" value={hex || '#000000'} onChange={e => onChange(e.target.value)} onBlur={onDone} /></label></div>}</div>
}
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const r = useRef<HTMLDialogElement>(null); useEffect(() => { const d = r.current!; if (!d.open) d.showModal() }, [])
  return <dialog ref={r} className={wide ? 'wide' : ''} aria-label={title} onClose={onClose} onClick={e => { if (e.target === r.current) onClose() }}><div className="modal"><header><h2>{title}</h2><button type="button" className="text" onClick={onClose}>Close</button></header>{children}</div></dialog>
}
/** Android hides files whose extension it does not know, .tintkite included, so there it offers every file and the reader checks. */
export function pick(accept: string, multiple = false): Promise<File[]> { if (android && accept.startsWith('.')) accept = '*/*'; return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.onchange = () => res([...(i.files ?? [])]); i.oncancel = () => res([]); i.click() }) }
export const Seg = ({ options, value, onPick, label }: { options: string[]; value: string; onPick: (s: string) => void; label: string }) => <div className="seg" role="group" aria-label={label}>{options.map(o => <button type="button" key={o} aria-pressed={o === value} onClick={() => onPick(o)}>{o[0].toUpperCase() + o.slice(1)}</button>)}</div>
