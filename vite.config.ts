import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { cpSync } from 'fs'
// Fonts and decoders that some PDFs need. They ship with the app, so PDFs open offline.
const pdf = { name: 'pdf-parts', apply: 'build' as const, closeBundle() { for (const d of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) cpSync('node_modules/pdfjs-dist/' + d, 'dist/pdf/' + d, { recursive: true }) } }
export default defineConfig({
  base: './', plugins: [react(), pdf],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
  test: { include: ['test/**/*.test.ts'] },
})
