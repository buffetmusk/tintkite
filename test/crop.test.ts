import { expect, test } from 'vitest'
import { pull, shaped, type Area } from '../src/lib/crop'
const all = { x: 0, y: 0, w: 400, h: 200 }, ok = (b: Area) => { expect(b.x).toBeGreaterThanOrEqual(-1e-6); expect(b.y).toBeGreaterThanOrEqual(-1e-6); expect(b.x + b.w).toBeLessThanOrEqual(400 + 1e-6); expect(b.y + b.h).toBeLessThanOrEqual(200 + 1e-6); expect(b.w).toBeGreaterThan(0) }
test('free crop follows each side and stays inside', () => {
  expect(pull(all, 'nw', 50, 20, 400, 200, null)).toEqual({ x: 50, y: 20, w: 350, h: 180 }); expect(pull(all, 'e', -100, 99, 400, 200, null)).toEqual({ x: 0, y: 0, w: 300, h: 200 })
  expect(pull({ x: 100, y: 50, w: 100, h: 100 }, 'move', 999, -999, 400, 200, null)).toEqual({ x: 300, y: 0, w: 100, h: 100 }); expect(pull(all, 'w', 9999, 0, 400, 200, null)).toEqual({ x: 376, y: 0, w: 24, h: 200 })
})
test('a fixed shape keeps its shape wherever it is pulled', () => {
  expect(shaped(all, 1, 400, 200)).toEqual({ x: 100, y: 0, w: 200, h: 200 }); expect(shaped({ x: 380, y: 0, w: 20, h: 20 }, 1, 400, 200)).toEqual({ x: 200, y: 0, w: 200, h: 200 })
  for (const r of [1, 0.5625, 1.7778]) for (const g of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) for (const [dx, dy] of [[30, 10], [-30, -10], [999, 999], [-999, -999]]) { const b = pull(shaped({ x: 150, y: 60, w: 50, h: 50 }, r, 400, 200), g, dx, dy, 400, 200, r); ok(b); expect(b.w / b.h).toBeCloseTo(r) }
})
