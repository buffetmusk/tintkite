import type { Clip, Said } from './types'
/* Cutting never changes the video. A clip lists the stretches to leave out, in seconds of the original, so any cut can be undone.
   "Page time" is what the viewer sees; "source time" is the original video. */
export type Span = [number, number]
/** Sorted, joined, and without slivers too short to see. */
export function tidy(spans: Span[], length: number): Span[] {
  const out: Span[] = []
  for (const [a, b] of spans.map(([a, b]) => [Math.max(0, a), Math.min(length, b)] as Span).filter(([a, b]) => b - a >= 0.04).sort((x, y) => x[0] - y[0])) { const l = out.at(-1); if (l && a - l[1] < 0.1) l[1] = Math.max(l[1], b); else out.push([a, b]) }
  return out
}
/** The stretches that play. */
export function kept(c: Clip): Span[] {
  const out: Span[] = []; let at = c.start
  for (const [a, b] of c.cuts ?? []) { if (b <= at) continue; if (a >= c.end) break; if (a > at) out.push([at, a]); at = b }
  if (at < c.end) out.push([at, c.end]); return out
}
export const lasts = (c: Clip) => kept(c).reduce((n, [a, b]) => n + b - a, 0)
export function toSource(c: Clip, t: number) { const k = kept(c); for (const [a, b] of k) { if (t < b - a) return a + Math.max(0, t); t -= b - a } return (k.at(-1)?.[1] ?? c.end) - 0.001 }
/** The reverse of toSource. A moment that was cut lands where the next kept one begins. */
export function toPage(c: Clip, t: number) { let at = 0; for (const [a, b] of kept(c)) { if (t < a) return at; if (t < b) return at + t - a; at += b - a } return at }
/** What plays, also divided where the person split it. */
export function parts(c: Clip): Span[] { return kept(c).flatMap(([a, b]) => { const m = [a, ...(c.marks ?? []).filter(t => t > a + 0.04 && t < b - 0.04), b]; return m.slice(1).map((t, i) => [m[i], t] as Span) }) }
/** The other way round: what a clip must say so that exactly these parts play. */
export function fromParts(p: Span[], length: number): Pick<Clip, 'start' | 'end' | 'cuts' | 'marks'> {
  const gaps = p.slice(1).map(([a], i) => [p[i][1], a] as Span), cuts = tidy(gaps, length), marks = gaps.filter(([a, b]) => b - a < 0.04).map(([a]) => a)
  return { start: p[0][0], end: p.at(-1)![1], cuts: cuts.length ? cuts : undefined, marks: marks.length ? marks : undefined }
}

/* ---------- loudness ---------- */
export const STEP = 0.02
export function levels(pcm: Float32Array, rate: number) { const n = Math.round(rate * STEP), out = new Float32Array(Math.floor(pcm.length / n)); for (let i = 0; i < out.length; i++) { let s = 0; for (let k = i * n; k < (i + 1) * n; k++) s += pcm[k] * pcm[k]; out[i] = Math.sqrt(s / n) } return out }
/** Pauses, judged against this recording's own voice and background noise. A little air is left around each word. */
export function pauses(l: Float32Array, min = 0.5, air = 0.12): Span[] {
  const s = [...l].sort((a, b) => a - b), at = (q: number) => s[Math.floor((s.length - 1) * q)] ?? 0, voice = at(0.95), floor = at(0.1); if (voice < 0.003) return []
  const limit = Math.min(voice * 0.3, Math.max(voice * 0.06, floor * 1.8)), out: Span[] = []; let from = -1
  for (let i = 0; i <= l.length; i++) if (i < l.length && l[i] < limit) { if (from < 0) from = i } else if (from >= 0) { const a = from * STEP, b = i * STEP; if (b - a >= min) out.push([from ? a + air : 0, i < l.length ? b - air : b]); from = -1 }
  return out
}
/** The quietest moment close by, so a cut does not clip a word. */
export function snap(l: Float32Array, t: number, reach = 0.12) { const i = Math.round(t / STEP), r = Math.round(reach / STEP); let best = i, low = Infinity; for (let k = Math.max(0, i - r); k <= Math.min(l.length - 1, i + r); k++) { const v = l[k] * (1 + Math.abs(k - i) / r / 4); if (v < low) { low = v; best = k } } return low < Infinity ? (best + 0.5) * STEP : t }

/* ---------- captions ---------- */
/** Short lines of what is still in the video. An entry of several words is a line someone wrote, and stays whole. */
export function lines(words: Said[], c: Clip): Said[] {
  const k = kept(c), inside = (w: Said) => { const m = (w.a + w.b) / 2, i = k.findIndex(([a, b]) => m >= a && m < b); return i }, out: (Said & { seg: number; own: boolean })[] = []
  for (const w of words) {
    const seg = inside(w); if (seg < 0) continue; const own = w.t.trim().includes(' '), l = out.at(-1)
    if (l && !own && !l.own && l.t.length + w.t.length <= 34 && w.a - l.b < 0.7 && !/[.?!。？！]$/.test(l.t)) { l.t += w.t; l.b = w.b; l.seg = seg } else out.push({ ...w, t: w.t.trimStart(), seg, own })
  }
  // Each line stays up until the next one, unless there is a real gap.
  return out.map(({ a, b, t }, i) => ({ a, t, b: out[i + 1] && out[i + 1].a - b < 0.7 ? Math.max(b, out[i + 1].a) : b + 0.15 }))
}
/** Where to split long sound for the listener: at a quiet moment, never more than 28 seconds apart. */
export function pieces(l: Float32Array): Span[] { const out: Span[] = [], n = l.length, big = 28 / STEP, small = 18 / STEP; let a = 0; while (a < n) { let b = n; if (n - a > big) { let low = Infinity; for (let i = a + small; i < a + big; i++) if (l[i] < low) { low = l[i]; b = i } } out.push([a * STEP, b * STEP]); a = b } return out }
