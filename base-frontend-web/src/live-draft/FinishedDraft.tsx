import { X } from 'lucide-react'
import type { Side } from '../api/supabase/series'
import { getHeroPortrait, getHeroStage } from '../broadcast/v2/lineup/heroArt'
import type { Tone } from './order'
import type { LiveDraftSession } from './useLiveDraft'
import './liveDraft.css'

interface FinishedDraftProps {
  session: LiveDraftSession
  sideLabels?: { a: string; b: string }
  blueSide?: Side
  /** Đã chốt đội hình thì chỉ xem, tránh mở lại lượt khi đang lên hình. */
  locked: boolean
  redoing: boolean
  onRedo: () => void
}

/** Sau khi đi hết lượt: vẫn thấy tướng cấm của hai đội và sửa được từng lượt. */
export function FinishedDraft({ session, sideLabels, blueSide = 'a', locked, redoing, onRedo }: FinishedDraftProps) {
  const entries = session.draft?.entries ?? []
  const names: Record<Tone, string> = {
    blue: sideLabels?.[blueSide] ?? 'Đội Xanh',
    red: sideLabels?.[blueSide === 'a' ? 'b' : 'a'] ?? 'Đội Đỏ',
  }
  const bans = entries.map((entry, at) => ({ ...entry, at })).filter(entry => entry.kind === 'ban')

  return <section className="ld ld-finished" aria-label="Kết quả cấm chọn">
    <div className="ld-finished-head">
      <strong>Đã đi hết lượt cấm chọn</strong>
      {!locked && <div className="ld-finished-actions">
        <button type="button" className="ld-btn" onClick={() => session.remove(entries.length - 1)}>Quay lại lượt cuối</button>
        <button type="button" className="ld-btn" aria-expanded={redoing} onClick={onRedo}>Làm lại cấm chọn</button>
      </div>}
    </div>
    <span className="ld-finished-hint">Tướng chưa đúng người thì bấm nút Đổi tướng, hoặc kéo thẻ tướng thả sang đồng đội. Đổi được cả sau khi chốt.</span>
    {bans.length > 0 && <div className="ld-finished-bans">
      {(['blue', 'red'] as const).map(tone => <div key={tone} className={`ld-finished-team ld-team--${tone}`} role="group" aria-label={`Tướng cấm của ${names[tone]}`}>
        <span className="ld-finished-name">{names[tone]} cấm</span>
        {bans.filter(ban => ban.tone === tone).map((ban, index) => {
          const image = ban.hero ? getHeroPortrait(ban.hero) ?? getHeroStage(ban.hero)?.src : null
          const className = `ld-ban ${ban.hero ? 'ld-ban--filled' : 'ld-ban--skip'}`
          const content = <>
            {image && <img className="ld-ban-img" src={image} alt="" onError={event => { event.currentTarget.hidden = true }} />}
            <span className="ld-ban-label">{ban.hero ?? 'Bỏ cấm'}</span>
          </>
          return locked ? <span key={ban.at} className={className} title={ban.hero ?? undefined}>{content}</span>
            : <button key={ban.at} type="button" className={className} title={`${ban.hero ?? 'Bỏ lượt cấm'} · bấm để cấm lại`}
              aria-label={`Cấm lại ô ${index + 1} của ${names[tone]}, đang là ${ban.hero ?? 'bỏ lượt cấm'}`}
              onClick={() => session.remove(ban.at)}>
              {content}<X className="ld-ban-x" aria-hidden="true" />
            </button>
        })}
      </div>)}
    </div>}
  </section>
}
