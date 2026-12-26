import { useLayoutEffect, useRef, useState } from 'react'
import type { Engine } from '../lib/engine'
import { isImage, isText } from '../lib/engine'
import { ActiveSelection, Group } from 'fabric'
import { keys } from '../lib/platform'
export interface At { x: number; y: number }
type Item = { label: string; key?: string; off?: boolean; on?: boolean; run: () => any } | null
/** What a right-click offers. Only what works on the thing that was clicked; the rest lives in the side panel. */
function itemsFor(e: Engine, at: At): Item[] {
  const s = e.selection, o = e.active as any
  if (!s.length) return [
    { label: 'Paste', key: '⌘V', off: !e.hasClip, run: () => e.pasteAt(at.x, at.y) }, { label: 'Select everything', key: '⌘A', off: !e.objects.length, run: () => e.selectAll() }, null,
    { label: 'Snapping', on: e.snapping, run: () => e.setSnapping(!e.snapping) }, { label: 'Fit to screen', key: '⌘0', run: () => e.fit() }]
  const many = o instanceof ActiveSelection, locked = s.some(x => x.locked), all = s.length === e.objects.length
  const first: Item[] = many ? [{ label: 'Group', key: '⌘G', run: () => e.group() }, ...(s.length > 2 ? [{ label: 'Space evenly across', off: locked, run: () => e.align('spreadX') }, { label: 'Space evenly down', off: locked, run: () => e.align('spreadY') }] : []), null]
    : isImage(o) && !(o as any).look?.empty && !locked ? [{ label: 'Crop', run: () => e.onCrop?.() }, null]
    : isText(o) && !(o as any).curve && !locked ? [{ label: 'Edit text', run: () => e.editText() }, null]
    : o instanceof Group && !(o as any).chart && !(o as any).qr && !locked ? [{ label: 'Ungroup', key: '⇧⌘G', run: () => e.ungroup() }, null] : []
  return [...first,
    { label: 'Copy', key: '⌘C', run: () => e.copy() }, { label: 'Paste', key: '⌘V', off: !e.hasClip, run: () => e.pasteAt(at.x, at.y) }, { label: 'Duplicate', key: '⌘D', run: () => e.duplicate() }, null,
    ...(all ? [] : [{ label: 'Bring to front', key: ']', run: () => e.order('front') }, { label: 'Bring forward', key: '⌘]', run: () => e.order('up') }, { label: 'Send backward', key: '⌘[', run: () => e.order('down') }, { label: 'Send to back', key: '[', run: () => e.order('back') }, null]),
    { label: locked ? 'Unlock' : 'Lock', key: '⇧⌘L', run: () => e.toggleLock() }, { label: 'Delete', key: '⌫', off: s.every(x => x.locked), run: () => e.remove() }]
}
export function Menu({ e, at, onClose }: { e: Engine; at: At; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null), [pos, setPos] = useState(at), close = useRef(onClose); close.current = onClose
  useLayoutEffect(() => {
    const el = box.current!, was = document.activeElement as HTMLElement | null, out = (x: Event) => { if (!el.contains(x.target as Node)) close.current() }, gone = () => close.current()
    setPos({ x: Math.max(8, Math.min(at.x, innerWidth - el.offsetWidth - 8)), y: Math.max(8, Math.min(at.y, innerHeight - el.offsetHeight - 8)) }); el.focus({ preventScroll: true })
    window.addEventListener('pointerdown', out, true); window.addEventListener('wheel', out, true); window.addEventListener('blur', gone); window.addEventListener('resize', gone)
    return () => { window.removeEventListener('pointerdown', out, true); window.removeEventListener('wheel', out, true); window.removeEventListener('blur', gone); window.removeEventListener('resize', gone); if (was && was !== document.body && was.tagName === 'BUTTON') was.focus({ preventScroll: true }) }
  }, [at])
  const step = (d: number) => { const l = [...box.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')], i = l.indexOf(document.activeElement as any); l[i < 0 ? (d > 0 ? 0 : l.length - 1) : (i + d + l.length) % l.length]?.focus() }
  return <div ref={box} className="menu" role="menu" aria-label="Actions" tabIndex={-1} style={{ left: pos.x, top: pos.y }} onContextMenu={x => x.preventDefault()}
    onKeyDown={x => { x.stopPropagation(); if (x.key === 'ArrowDown' || x.key === 'ArrowUp') { x.preventDefault(); step(x.key === 'ArrowDown' ? 1 : -1) } else if (x.key === 'Escape' || x.key === 'Tab') { x.preventDefault(); onClose() } }}>
    {itemsFor(e, at).map((m, i) => m ? <button key={m.label} type="button" role={m.on === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={m.on} disabled={m.off} onClick={() => { onClose(); m.run() }}>{m.label}<kbd>{m.on === undefined ? keys(m.key ?? '') : m.on ? 'On' : 'Off'}</kbd></button> : <hr key={i} />)}</div>
}
