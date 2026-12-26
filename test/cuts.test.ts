import { expect, test } from 'vitest'
import { fromParts, kept, lasts, levels, lines, parts, pauses, pieces, snap, tidy, toPage, toSource } from '../src/lib/cuts'
const clip = (x: any = {}) => ({ src: '', poster: '', w: 2, h: 2, length: 10, start: 1, end: 9, volume: 1, sound: true, ...x })
// Tone where on says so, faint noise elsewhere.
const pcm = (len: number, on: (t: number) => boolean) => Float32Array.from({ length: len * 1000 }, (_, i) => (on(i / 1000) ? Math.sin(i) * 0.5 : Math.sin(i * 7) * 0.002))
test('cuts join up, stay in range and lose slivers', () => { expect(tidy([[5, 6], [2, 3], [2.5, 4], [4.05, 4.5], [7, 7.01], [9, 99]], 10)).toEqual([[2, 4.5], [5, 6], [9, 10]]) })
test('page time maps onto what is kept', () => {
  const c = clip({ cuts: [[0, 2], [4, 6], [8, 10]] }); expect(kept(c)).toEqual([[2, 4], [6, 8]]); expect(lasts(c)).toBe(4)
  expect([0, 1.5, 2, 3.5].map(t => toSource(c, t))).toEqual([2, 3.5, 6, 7.5]); expect(toSource(c, 50)).toBeCloseTo(7.999); expect(kept(clip())).toEqual([[1, 9]])
})
test('finds pauses, keeps short gaps and leaves air', () => {
  const l = levels(pcm(6, t => (t > 0.8 && t < 2) || (t > 2.2 && t < 3) || (t > 4 && t < 5.9)), 1000), p = pauses(l); expect(p.length).toBe(2)
  expect(p[0][0]).toBe(0); expect(p[0][1]).toBeCloseTo(0.68, 1); expect(p[1][0]).toBeCloseTo(3.12, 1); expect(p[1][1]).toBeCloseTo(3.88, 1); expect(pauses(levels(new Float32Array(5000), 1000))).toEqual([])
  expect(snap(l, 1.93)).toBeGreaterThan(2); expect(snap(l, 1.4)).toBeCloseTo(1.4, 0)
})
test('long sound splits at quiet moments', () => { const l = new Float32Array(3500).fill(1); l[1200] = 0; const p = pieces(l); expect(p[0]).toEqual([0, 24]); expect(p.at(-1)![1]).toBeCloseTo(70); for (const [a, b] of p) expect(b - a).toBeLessThanOrEqual(28.01) })
test('captions drop cut words and break at sentences', () => {
  const w = (t: string, a: number) => ({ t: ' ' + t, a, b: a + 0.3 }), words = [w('So', 1.1), w('um', 1.5), w('hello', 2), w('there.', 2.4), w('Next', 2.9), w('one', 3.3)]
  expect(lines(words, clip({ cuts: [[1.45, 1.9]] })).map(l => l.t)).toEqual(['So hello there.', 'Next one'])
  expect(lines([...words.slice(0, 2), { t: 'My own line', a: 2, b: 3 }], clip()).map(l => l.t)).toEqual(['So um', 'My own line'])
})

test('split, drop and trim parts, and come back to the same clip', () => {
  const c = clip({ marks: [3, 5] }); expect(parts(c)).toEqual([[1, 3], [3, 5], [5, 9]]); expect(kept(c)).toEqual([[1, 9]])
  expect(fromParts(parts(c), 10)).toEqual({ start: 1, end: 9, cuts: undefined, marks: [3, 5] })
  const d = { ...c, ...fromParts([[1, 3], [5, 9]], 10) }; expect(d.cuts).toEqual([[3, 5]]); expect(d.marks).toBeUndefined(); expect(parts(d)).toEqual([[1, 3], [5, 9]])
  expect(fromParts([[3, 5], [5, 8]], 10)).toEqual({ start: 3, end: 8, cuts: undefined, marks: [5] })
  for (const t of [0, 1.5, 2, 5.9]) expect(toPage(d, toSource(d, t))).toBeCloseTo(t); expect(toPage(d, 4)).toBe(2); expect(toPage(d, 50)).toBe(6)
})
