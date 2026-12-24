import { useState, type CSSProperties } from 'react'
import type { ArtPage } from '../../platform/config'
import { artOf, SKINS, type ArtPlacement } from '../../platform/skins'
import { useAppConfig } from '../../platform/store'

export type { ArtPlacement }

export function ArtBackdrop({ placement, priority = false, sizes = '100vw' }: {
  placement: ArtPlacement
  priority?: boolean
  sizes?: string
}) {
  const { ui } = useAppConfig()
  const [failed, setFailed] = useState('')
  const { path, desktop, mobile } = artOf(placement, ui.art[placement as ArtPage])
  const native = path !== failed ? SKINS[path] : undefined
  return (
    <div className="tq-art" data-art={placement} aria-hidden="true"
      style={priority && native ? { '--banner-art': `url("${native}")` } as CSSProperties : undefined}>
      {native && <img
        src={native}
        sizes={priority ? undefined : sizes}
        alt=""
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        style={{ '--art-desktop': desktop, '--art-mobile': mobile } as CSSProperties}
        onError={() => setFailed(path)}
      />}
    </div>
  )
}
