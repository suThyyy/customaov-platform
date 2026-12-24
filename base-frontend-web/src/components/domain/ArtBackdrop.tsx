import { useState, type CSSProperties } from 'react'
import type { ArtPage } from '../../platform/config'
import { artOf, SKINS, type ArtPlacement } from '../../platform/skins'
import { useAppConfig } from '../../platform/store'
import { MotionArt } from './MotionArt'

export type { ArtPlacement }

/** Only `priority` art (the page background) moves; list cards keep the still so clips never pile up. */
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
    <div className="tq-art" data-art={placement} aria-hidden="true">
      {native && <MotionArt
        path={path}
        motion={priority}
        sizes={priority ? undefined : sizes}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        style={{ '--art-desktop': desktop, '--art-mobile': mobile } as CSSProperties}
        onError={() => setFailed(path)}
      />}
    </div>
  )
}
