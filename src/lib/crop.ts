/* The crop box, in pixels of the original picture. */
export interface Area { x: number; y: number; w: number; h: number }
const within = (n: number, a: number, b: number) => Math.min(Math.max(n, a), Math.max(a, b))
/** The largest box of a shape, as close as possible to where the current one is. */
export function shaped(b: Area, ratio: number, W: number, H: number): Area { const w = Math.min(W, H * ratio), h = w / ratio; return { x: within(b.x + b.w / 2 - w / 2, 0, W - w), y: within(b.y + b.h / 2 - h / 2, 0, H - h), w, h } }
/** Pull a side or corner (n, s, e, w, ne…), or move the whole box. It never leaves the picture, and a fixed shape stays that shape. */
export function pull(b: Area, grip: string, dx: number, dy: number, W: number, H: number, ratio: number | null): Area {
  if (grip === 'move') return { ...b, x: within(b.x + dx, 0, W - b.w), y: within(b.y + dy, 0, H - b.h) }
  const least = Math.min(24, W, H), E = grip.includes('e'), O = grip.includes('w'), N = grip.includes('n'), S = grip.includes('s'), right = b.x + b.w, low = b.y + b.h
  const roomW = E ? W - b.x : O ? right : W, roomH = S ? H - b.y : N ? low : H
  let w = E ? within(b.w + dx, least, roomW) : O ? within(b.w - dx, least, roomW) : b.w, h = S ? within(b.h + dy, least, roomH) : N ? within(b.h - dy, least, roomH) : b.h
  if (ratio) {
    // A side grows the box evenly across, a corner follows whichever direction was pulled further.
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, maxW = E || O ? roomW : 2 * Math.min(cx, W - cx), maxH = N || S ? roomH : 2 * Math.min(cy, H - cy)
    w = Math.min(E || O ? (N || S ? Math.max(w, h * ratio) : w) : h * ratio, maxW, maxH * ratio); h = w / ratio
    return { x: E ? b.x : O ? right - w : cx - w / 2, y: S ? b.y : N ? low - h : cy - h / 2, w, h }
  }
  return { x: O ? right - w : b.x, y: N ? low - h : b.y, w, h }
}
