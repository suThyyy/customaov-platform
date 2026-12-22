import { useState, type CSSProperties } from 'react'
import art from '../../lib/thienQuangArt.json'
import { localArtReview } from '../../lib/localArtReview'

export type ArtPlacement = keyof typeof art

export function ArtBackdrop({ placement, priority = false, sizes = '100vw' }: {
  placement: ArtPlacement
  priority?: boolean
  sizes?: string
}) {
  const [failed, setFailed] = useState<ArtPlacement>()
  const positions = localArtReview ? art[placement] : undefined
  const native = positions && failed !== placement ? `/asset/skins/${positions[0]}` : undefined
  return (
    <div className="tq-art" data-art={placement} aria-hidden="true"
      style={priority && native ? { '--banner-art': `url("${native}")` } as CSSProperties : undefined}>
      {native && positions && <img
        src={native}
        sizes={priority ? undefined : sizes}
        alt=""
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        style={{ '--art-desktop': positions[2], '--art-mobile': positions[3] } as CSSProperties}
        onError={() => setFailed(placement)}
      />}
    </div>
  )
}
