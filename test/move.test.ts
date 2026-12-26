import { expect, test } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { createRequire } from 'module'
import { tmpdir } from 'os'
import { join } from 'path'
const { move } = createRequire(import.meta.url)('../electron/move.cjs')
test('designs follow the app to its new name, once, and the old folder stays', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tintkite-move-')), from = join(dir, 'Canwow'), to = join(dir, 'Tintkite'); mkdirSync(to)
  expect(move(from, to)).toBe(false)
  mkdirSync(join(from, 'IndexedDB', 'x'), { recursive: true }); writeFileSync(join(from, 'IndexedDB', 'x', 'a'), 'one'); writeFileSync(join(from, 'connections.bin'), 'secret')
  mkdirSync(join(to, 'IndexedDB.part')); writeFileSync(join(to, 'IndexedDB.part', 'half'), '')
  expect(move(from, to)).toBe(true); expect(readFileSync(join(to, 'IndexedDB', 'x', 'a'), 'utf8')).toBe('one'); expect(existsSync(join(to, 'IndexedDB', 'half'))).toBe(false)
  expect(existsSync(join(to, 'connections.bin'))).toBe(false); expect(existsSync(join(from, 'IndexedDB', 'x', 'a'))).toBe(true)
  writeFileSync(join(from, 'IndexedDB', 'x', 'a'), 'two'); expect(move(from, to)).toBe(false); expect(readFileSync(join(to, 'IndexedDB', 'x', 'a'), 'utf8')).toBe('one')
})
