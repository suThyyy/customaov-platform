import { useState } from 'react'

// Only self-contained, release-cleared badges belong here.
const badges: Record<string, string | null> = { 'chien-than': null }

export function RankName({ id, label }: { id: string; label: string }) {
  const [failed, setFailed] = useState('')
  const src = badges[id]
  return <span className="inline-flex items-center gap-2">
    {src && failed !== src && <img width={24} height={24} src={src} alt="" onError={()=>setFailed(src)}/>}
    {label}
  </span>
}
