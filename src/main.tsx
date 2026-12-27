import '@fontsource-variable/archivo/wdth.css'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { stopCoasting } from './lib/coasting'
import { keepOffline } from './lib/offline'

// First, so that a version that fails to draw can still be replaced by a fixed one.
keepOffline()
stopCoasting()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
