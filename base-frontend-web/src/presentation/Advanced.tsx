import { useState, type ReactNode } from 'react'

export function Advanced({children}: {children: ReactNode}) {
  const [shown, show] = useState(false)
  return <details onToggle={e=>show(e.currentTarget.open)}>
    <summary>Nâng cao · Quản lý nguồn OBS</summary>
    {shown && children}
  </details>
}
