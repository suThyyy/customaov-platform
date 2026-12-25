import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import type { GameLane } from '../../../api/supabase/series'
import { LANE_BY_KEY } from '../../../broadcast/v2/control/lineup/lanes'
import './giveHero.css'

interface Mate {
  id: string
  name: string
  hero: string | null
  lane?: GameLane | null
}

interface GiveHeroMenuProps {
  hero: string
  mates: Mate[]
  onGive: (mateId: string) => void
  onClose: () => void
}

/** Host chọn đồng đội cầm tướng này; bấm tên là đổi ngay. Đặt trong thẻ `li` của người đang cầm. */
export function GiveHeroMenu({ hero, mates, onGive, onClose }: GiveHeroMenuProps) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const card = root.current?.closest('li')?.querySelector('button')
    root.current?.querySelector<HTMLElement>('.give-hero-mate')?.focus({ preventScroll: true })
    return () => {
      if (document.activeElement && document.activeElement !== document.body) return
      const back = opener?.isConnected && opener !== document.body ? opener : card
      back?.focus({ preventScroll: true })
    }
  }, [])

  return (
    <div ref={root} className="give-hero" role="group" aria-label={`Chọn người cầm ${hero}`}>
      <div className="give-hero-head">
        <strong>Ai cầm {hero}?</strong>
        <button type="button" className="give-hero-close" aria-label="Đóng" onClick={onClose}>
          <X aria-hidden="true" />
        </button>
      </div>
      <div className="give-hero-mates">
        {mates.map(mate => (
          <button
            key={mate.id}
            type="button"
            className="give-hero-mate"
            aria-label={`Đưa ${hero} cho ${mate.name}`}
            title={mate.name}
            onClick={() => onGive(mate.id)}
          >
            {mate.lane && (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={LANE_BY_KEY[mate.lane].path} />
              </svg>
            )}
            <span className="give-hero-text">
              <span className="give-hero-name">{mate.name}</span>
              <span className="give-hero-now">{mate.hero ? `Đang cầm ${mate.hero}` : 'Chưa có tướng'}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
