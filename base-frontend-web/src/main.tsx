import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './thienQuang.css'
import './layouts.css'
import { lazy, Suspense } from 'react'

if (location.pathname === '/overlay') {
  document.documentElement.style.background = 'transparent'
  document.body.style.background = 'transparent'
  document.body.style.margin = '0'
  document.body.style.overflow = 'hidden'
}

const App = location.pathname === '/obs'
  ? lazy(() => import('./broadcast/Broadcast').then(m => ({ default: m.Source })))
  : location.pathname === '/overlay'
    ? lazy(() => import('./broadcast/v2/Output').then(m => ({ default: m.Output })))
    : lazy(() => import('./App'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}><App /></Suspense>
  </StrictMode>,
)
