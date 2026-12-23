import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './thienQuang.css'
import './layouts.css'
import { lazy, Suspense } from 'react'
import { startAppConfig } from './platform/store'

startAppConfig()
const App = location.pathname==='/obs'
  ? lazy(()=>import('./broadcast/Broadcast').then(m=>({default:m.Source})))
  : lazy(()=>import('./App'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}><App /></Suspense>
  </StrictMode>,
)
