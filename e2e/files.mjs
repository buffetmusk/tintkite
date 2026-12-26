// Opening files from Finder or File Explorer in the real desktop shell. Pass the path of a packaged app to test that instead.
import { _electron } from 'playwright'
import assert from 'assert/strict'
import { cpSync, mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
const dir = mkdtempSync(join(tmpdir(), 'tintkite-files-')), photo = join(dir, 'Beach day.png'), odd = join(dir, 'secret.txt'); cpSync(resolve('build/icon.png'), photo); writeFileSync(odd, 'no')
const exe = process.argv[2], a = await _electron.launch({ ...(exe ? { executablePath: exe, args: [] } : { args: ['.'] }), ...{ env: { ...process.env, TINTKITE_HIDDEN: '1', TINTKITE_PORT: '47996' } }, args: [...(exe ? [] : ['.']), '--user-data-dir=' + join(dir, 'data'), photo, odd] }), p = await a.firstWindow(); p.setDefaultTimeout(20000)
await p.waitForFunction(() => window.tintkite?.doc.name === 'Beach day' && tintkite.objects.length === 1); assert.equal(await p.evaluate(() => tintkite.doc.w), 1024); console.log('PASS opens a file at launch')
const pdf = join(dir, 'Flyer.pdf'), text = 'BT /F1 40 Tf 40 100 Td (Hello PDF) Tj ET', parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${text.length}>>stream\n${text}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
writeFileSync(pdf, '%PDF-1.4\n' + parts.map((x, i) => `${i + 1} 0 obj${x}endobj\n`).join('') + 'trailer<</Root 1 0 R>>')
await a.evaluate(({ app }, f) => app.emit('open-file', { preventDefault() {} }, f), pdf); await p.waitForFunction(() => window.tintkite?.doc.name === 'Flyer' && tintkite.objects.length === 1)
// The font is not inside the file, so this also proves the bundled PDF fonts are found.
const dark = await p.evaluate(() => { const i = tintkite.objects[0].getElement(), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, i.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] < 90 && d[k + 3] > 200) n++; return n }); assert.ok(dark > 5000, 'text drawn: ' + dark); console.log('PASS opens a PDF while running')
await p.getByRole('button', { name: 'All designs' }).click(); await p.getByRole('heading', { name: 'Yours' }).waitFor(); assert.equal(await p.locator('.tile', { hasText: 'Beach day' }).count(), 1); assert.equal(await p.locator('.tile', { hasText: 'secret' }).count(), 0); console.log('PASS keeps both, ignores other files')
await a.close(); process.exit(0)
