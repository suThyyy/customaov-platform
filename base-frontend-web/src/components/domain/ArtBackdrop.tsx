import { useState, type CSSProperties } from 'react'
import art from '../../lib/thienQuangArt.json'

const skins = import.meta.glob<string>('../../../asset/skins/**/*.{jpg,jpeg,png,webp,avif}', {
  eager: true, query: '?url', import: 'default',
})

export type ArtPlacement = keyof typeof art

export function ArtBackdrop({ placement, priority = false, sizes = '100vw' }: {
  placement: ArtPlacement
  priority?: boolean
  sizes?: string
}) {
  const [failed, setFailed] = useState<ArtPlacement>()
  const positions = art[placement]
  const native = positions && failed !== placement ? skins[`../../../asset/skins/${positions[0]}`] : undefined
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
