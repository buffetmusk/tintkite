import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { custom, GROUPS, label } from '../lib/fonts'
/** Every font shown in its own letters. Opens in place, filters as you type. */
export function FontPick({ name, value, onPick }: { name: string; value: string; onPick: (f: string) => void }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(''), box = useRef<HTMLDivElement>(null), hit = (f: string) => label(f).toLowerCase().includes(q.trim().toLowerCase())
  const list = ([['Yours', custom], ...Object.entries(GROUPS)] as [string, string[]][]).map(([g, l]) => [g, g.toLowerCase() === q.trim().toLowerCase() ? l : l.filter(hit)] as const).filter(x => x[1].length)
  useEffect(() => { if (open) { box.current!.querySelector('.names [aria-selected=true]')?.scrollIntoView({ block: 'center' }) } else setQ('') }, [open])
  const shut = () => { setOpen(false); box.current?.querySelector('button')?.focus() }
  return <div className="fontpick" ref={box} onKeyDown={x => { if (x.key === 'Escape' && open) { x.stopPropagation(); shut() } }}>
    <button type="button" className="now" aria-label={name} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}><span style={{ fontFamily: `"${value}"` }}>{label(value)}</span><ChevronDown size={14} /></button>
    {open && <><input type="search" autoFocus={matchMedia('(hover:hover)').matches} placeholder="Find a font" aria-label="Find a font" value={q} onChange={x => setQ(x.target.value)} onKeyDown={x => { if (x.key !== 'Escape') x.stopPropagation(); if (x.key === 'Enter' && list.length) { x.preventDefault(); onPick(list[0][1][0]); shut() } }} />
      <div className="names" role="listbox" aria-label="Fonts">{list.map(([g, l]) => <div key={g} role="group" aria-label={g}><small>{g}</small>{l.map(f => <button type="button" key={f} role="option" aria-selected={f === value} style={{ fontFamily: `"${f}"` }} onClick={() => onPick(f)}>{label(f)}</button>)}</div>)}{!list.length && <p className="empty">No font by that name.</p>}</div></>}</div>
}
