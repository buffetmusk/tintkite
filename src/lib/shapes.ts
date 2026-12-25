import type { Obj } from './types'
/* Plain-JSON builders shared by every template file. */
const base = { originX: 'left', originY: 'top' }
const I = 'Inter Variable'
export const text = (t: string, left: number, top: number, width: number, fontSize: number, fill: string, o: Obj = {}): Obj =>
  ({ type: 'Textbox', ...base, text: t, left, top, width, fontSize, fill, fontFamily: I, fontWeight: 400, lineHeight: 1.12, height: fontSize * 1.13 * (t.split('\n').length) * (o.lineHeight ?? 1.12), ...o })
export const rect = (left: number, top: number, width: number, height: number, fill: any, o: Obj = {}): Obj => ({ type: 'Rect', ...base, left, top, width, height, fill, strokeWidth: 0, ...o })
export const circle = (cx: number, cy: number, r: number, fill: any, o: Obj = {}): Obj => ({ type: 'Circle', ...base, left: cx - r, top: cy - r, radius: r, width: r * 2, height: r * 2, fill, strokeWidth: 0, ...o })
export const path = (d: string, left: number, top: number, width: number, height: number, fill: any, o: Obj = {}): Obj => ({ type: 'Path', ...base, path: d, left, top, width, height, fill, strokeWidth: 0, ...o })
