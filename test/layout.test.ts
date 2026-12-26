import { describe, expect, it } from 'vitest'
import { centerOf, colorsOf, contrast, fillFields, paletteMap, nudgeStep, parseCsv, placeAt, refit, restack, samePlace, snap, swapColors } from '../src/lib/layout'
import { TEMPLATES } from '../src/lib/templates'
import { FORMATS } from '../src/lib/types'
const r = (o: any) => ({ type: 'Rect', left: 0, top: 0, width: 100, height: 100, scaleX: 1, scaleY: 1, angle: 0, ...o })
describe('layout', () => {
  it('keeps a full-page rect covering the page', () => { const o = refit(r({ width: 1080, height: 1080 }), 1080, 1080, 1080, 1920); expect(centerOf(o)).toMatchObject({ x: 540, y: 960, w: 1080, h: 1920 }) })
  it('covers with a photo without stretching it', () => { const o = refit(r({ type: 'Image', width: 1080, height: 1080 }), 1080, 1080, 1920, 1080); expect(o.scaleX).toBeCloseTo(o.scaleY); expect(centerOf(o).w).toBeGreaterThanOrEqual(1919) })
  it('places rotated items by centre', () => { const c = centerOf(placeAt(r({ angle: 37 }), 300, 200)); expect(c.x).toBeCloseTo(300); expect(c.y).toBeCloseTo(200) })
  it('keeps item centres on the page for every template and format', () => { for (const t of TEMPLATES) for (const f of FORMATS) for (const p of t.pages) for (const o of p.objects) { const a = centerOf(o); if (a.x < 0 || a.x > t.w || a.y < 0 || a.y > t.h) continue; const c = centerOf(refit(o, t.w, t.h, f.w, f.h)); expect(c.x >= -1 && c.x <= f.w + 1 && c.y >= -1 && c.y <= f.h + 1, `${t.id} to ${f.id}`).toBe(true) } })
  it('keeps a pasted item in its corner, edge or middle on another size', () => {
    expect(samePlace(980, 980, 1080, 1080, 1080, 1920)).toEqual({ x: 980, y: 1820, k: 1 }); expect(samePlace(100, 100, 1080, 1080, 2160, 2160)).toEqual({ x: 200, y: 200, k: 2 }); expect(samePlace(540, 540, 1080, 1080, 1080, 1920)).toEqual({ x: 540, y: 960, k: 1 })
  })
  it('snaps only within tolerance', () => { const page = [{ l: 0, t: 0, w: 1000, h: 1000 }]; expect(snap({ l: 447, t: 300, w: 100, h: 100 }, page, 6)).toMatchObject({ dx: 3, x: 500, y: null }); expect(snap({ l: 430, t: 300, w: 100, h: 100 }, page, 6).x).toBeNull() })
})
describe('arrange', () => {
  const go = (to: any, ...p: number[]) => restack(5, new Set(p), to).join('')
  it('moves one layer a step or all the way', () => { expect(go('up', 1)).toBe('02134'); expect(go('down', 1)).toBe('10234'); expect(go('front', 1)).toBe('02341'); expect(go('back', 3)).toBe('30124') })
  it('moves several as one and keeps their order', () => { expect(go('up', 1, 2)).toBe('03124'); expect(go('down', 2, 3)).toBe('02314'); expect(go('front', 3, 0)).toBe('12403') })
  it('leaves layers at the end alone', () => { expect(go('up', 3, 4)).toBe('01234'); expect(go('down', 0, 1)).toBe('01234') })
  it('makes every arrow press visible', () => { expect(nudgeStep(1)).toBe(1); expect(nudgeStep(4)).toBe(1); expect(nudgeStep(0.2)).toBe(5) })
})
describe('data', () => {
  it('reads quoted CSV', () => expect(parseCsv('\uFEFFname,note\r\n"Lee, A","said ""hi""\nthere"\n\nBo,x')).toEqual([{ name: 'Lee, A', note: 'said "hi"\nthere' }, { name: 'Bo', note: 'x' }]))
  it('fills fields, also in groups, and leaves unknown ones', () => { const p = fillFields({ background: '', objects: [{ text: 'Hi {{ name }}' }, { objects: [{ text: '{{x}}' }] }] }, { name: '$& Bo' }); expect(p.objects[0].text).toBe('Hi $& Bo'); expect(p.objects[1].objects[0].text).toBe('{{x}}') })
  it('recolours by lightness', () => { const p = { background: '#ffffff', objects: [{ fill: '#000000' }] }; const q = swapColors(p, paletteMap(colorsOf(p), ['#f0f0f0', '#111111'])); expect(q.background).toBe('#f0f0f0'); expect(q.objects[0].fill).toBe('#111111') })
  it('measures contrast', () => expect(contrast('#000', '#fff')).toBeCloseTo(21))
})
