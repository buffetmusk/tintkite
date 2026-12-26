import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { restoreFonts } from './lib/fonts'
import { sweep } from './lib/db'
import './style.css'
sweep().catch(() => {}).then(restoreFonts).catch(() => {}).finally(() => createRoot(document.getElementById('root')!).render(<App />))
