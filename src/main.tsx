import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { restoreFonts } from './lib/fonts'
import './style.css'
restoreFonts().catch(() => {}).finally(() => createRoot(document.getElementById('root')!).render(<App />))
