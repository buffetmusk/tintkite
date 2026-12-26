import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { restoreFonts } from './lib/fonts'
import { sweep } from './lib/db'
import './style.css'
/** The mark finishes drawing, then makes way. It never blocks a click. */
function splash() { const s = document.getElementById('splash'); if (s) setTimeout(() => { s.classList.add('off'); setTimeout(() => s.remove(), 300) }, Math.max(60, 850 - performance.now())) }
sweep().catch(() => {}).then(restoreFonts).catch(() => {}).finally(() => { createRoot(document.getElementById('root')!).render(<App />); splash() })
