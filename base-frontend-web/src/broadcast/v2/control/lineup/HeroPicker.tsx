import { useEffect, useMemo, useRef, useState } from 'react'
import type { HeroRole } from '../../../../game-data'
import type { ControlMember, DisplaySide, DraftSlot, Lane } from '../../contract'
import { getHeroPortrait, getHeroSkinName, getHeroStage } from '../../lineup/heroArt'
import { normalizeHeroKey, searchHeroes } from '../../lineup/heroSearch'
import { LANE_BY_KEY, LANES } from './lanes'

export function LaneIcon({ lane }: { lane: Lane }) {
  return (
    <svg className="obsl-lane-ic" viewBox="0 0 24 24" aria-hidden="true">
      <path d={LANE_BY_KEY[lane].path} />
    </svg>
  )
}

export function HeroFace({ hero, tile = false }: { hero: string | null; tile?: boolean }) {
  const tileClass = tile ? ' obsl-face--tile' : ''
  if (tile) {
    const portrait = getHeroPortrait(hero)
    if (portrait) {
      return (
        <span className={`obsl-face${tileClass}`}>
          <img src={portrait} alt="" loading="lazy" decoding="async" />
        </span>
      )
    }
    const stage = getHeroStage(hero)
    if (stage) {
      return (
        <span className={`obsl-face${tileClass}`}>
          <img
            src={stage.src}
            alt=""
            loading="lazy"
            decoding="async"
            style={{ objectPosition: stage.position }}
          />
        </span>
      )
    }
  } else {
    const stage = getHeroStage(hero)
    if (stage) {
      return (
        <span className={`obsl-face${tileClass}`}>
          <img src={stage.src} alt="" style={{ objectPosition: stage.position }} />
        </span>
      )
    }
  }
  if (hero) {
    const initials = hero
      .split(/\s+/)
      .map(word => word[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase()
    return (
      <span className={`obsl-face obsl-face--text${tileClass}`} aria-hidden="true">
        {initials}
      </span>
    )
  }
  return <span className={`obsl-face obsl-face--empty${tileClass}`} aria-hidden="true" />
}

export interface HeroPickerProps {
  member: ControlMember
  teamSlotNumber: number
  slot: DraftSlot
  teamLabel: string
  displaySide: DisplaySide
  gameNumber: number
  catalog: readonly string[]
  catalogStatus: 'loading' | 'ready' | 'error'
  onRetryCatalog(): void
  roleMap?: ReadonlyMap<string, HeroRole>
  usedHeroes: ReadonlyMap<string, string>
  onSelectLane(lane: Lane): void
  onSelectHero(hero: string): void
  onClose(): void
}

export function HeroPicker({
  member,
  teamSlotNumber,
  slot,
  teamLabel,
  displaySide,
  gameNumber,
  catalog,
  catalogStatus,
  onRetryCatalog,
  roleMap,
  usedHeroes,
  onSelectLane,
  onSelectHero,
  onClose,
}: HeroPickerProps) {
  const [query, setQuery] = useState('')
  const [hoveredHero, setHoveredHero] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    searchRef.current?.focus({ preventScroll: true })
  }, [member.memberId])

  const results = useMemo(
    () => searchHeroes(catalog, query, { roles: roleMap }),
    [catalog, query, roleMap],
  )

  const previewHero = hoveredHero ?? slot.hero
  const previewStage = getHeroStage(previewHero)
  const previewSkinName = getHeroSkinName(previewHero)
  const currentLane = slot.lane ? LANE_BY_KEY[slot.lane] : null

  const pickHero = (heroName: string) => {
    setQuery('')
    setHoveredHero(null)
    onSelectHero(heroName)
  }

  return (
    <section
      className={`obsl-picker obsl-picker--${displaySide}`}
      role="region"
      aria-labelledby="obsl-pk-title"
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <div className="obsl-pk-head">
        <div>
          <h3 id="obsl-pk-title">
            Chọn tướng<i className="obsl-sep">/</i>
            {member.name}
          </h3>
          <p>
            {teamLabel}
            <i className="obsl-sep">/</i>Ván {gameNumber}
            <i className="obsl-sep">/</i>Ô {teamSlotNumber}
          </p>
        </div>
        <button
          type="button"
          className="obsl-icon-btn"
          aria-label="Đóng bảng chọn tướng"
          onClick={onClose}
        >
          <svg className="obsl-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12" />
            <path d="M18 6 6 18" />
          </svg>
        </button>
      </div>

      <div className="obsl-pk-body">
        <div className="obsl-pk-main">
          <div className="obsl-pk-lanes" role="group" aria-label={`Đường của ${member.name}`}>
            {LANES.map(lane => (
              <button
                key={lane.key}
                type="button"
                aria-pressed={slot.lane === lane.key}
                onClick={() => onSelectLane(lane.key)}
              >
                <LaneIcon lane={lane.key} />
                <span>{lane.long}</span>
              </button>
            ))}
          </div>
          <p className="obsl-help">
            Chọn đường đã có người trong đội thì hai người đổi đường cho nhau.
          </p>

          <div className="obsl-pk-search">
            <svg className="obsl-icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-4-4" />
            </svg>
            <label className="obsl-sr-only" htmlFor="obsl-hero-search">
              Tìm tướng
            </label>
            <input
              ref={searchRef}
              id="obsl-hero-search"
              type="search"
              autoComplete="off"
              spellCheck={false}
              placeholder="Tìm tướng theo tên, không cần dấu"
              value={query}
              aria-describedby="obsl-hero-hint"
              onChange={event => setQuery(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  const first = results[0]
                  if (first) pickHero(first.name)
                }
              }}
            />
          </div>
          <p className="obsl-help" id="obsl-hero-hint">
            Nhấn Enter để chọn tướng đầu tiên trong danh sách.
          </p>

          {catalogStatus === 'error' && (
            <div className="obsl-banner obsl-banner--bad" role="alert">
              <div className="obsl-banner-text">
                <b>Chưa tải được danh sách tướng</b>
                <p>Các tướng đã có trong nháp vẫn hiển thị bên dưới.</p>
              </div>
              <div className="obsl-banner-actions">
                <button type="button" className="obsl-btn" onClick={onRetryCatalog}>
                  Thử lại
                </button>
              </div>
            </div>
          )}

          {catalogStatus === 'loading' && results.length === 0 ? (
            <p className="obsl-empty" role="status">
              Đang tải danh sách tướng…
            </p>
          ) : results.length === 0 ? (
            <p className="obsl-empty">
              {query.trim()
                ? `Không có tướng tên "${query}". Thử gõ ít chữ hơn.`
                : 'Chưa có tướng nào trong danh mục.'}
            </p>
          ) : (
            <ul className="obsl-hero-grid" aria-label="Tướng">
              {results.map(item => {
                const key = normalizeHeroKey(item.name)
                const usedBy = usedHeroes.get(key)
                const isSelected = Boolean(slot.hero && normalizeHeroKey(slot.hero) === key)
                const usedId = usedBy ? `obsl-used-${key}` : undefined
                return (
                  <li key={item.name}>
                    <button
                      type="button"
                      className="obsl-hero"
                      aria-pressed={isSelected}
                      aria-describedby={usedId}
                      onMouseEnter={() => setHoveredHero(item.name)}
                      onFocus={() => setHoveredHero(item.name)}
                      onClick={() => pickHero(item.name)}
                    >
                      <HeroFace hero={item.name} tile />
                      <span className="obsl-hero-name">{item.name}</span>
                      {usedBy && <small id={usedId}>{usedBy}</small>}
                      {isSelected && (
                        <span className="obsl-hero-check" aria-hidden="true">
                          <svg className="obsl-icon" viewBox="0 0 24 24">
                            <path d="m5 12 5 5L20 7" />
                          </svg>
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <aside className="obsl-pk-art" aria-label="Tướng đang xem">
          <div className="obsl-pk-art-img">
            {previewStage && (
              <img
                src={previewStage.src}
                alt=""
                style={{ objectPosition: previewStage.position }}
              />
            )}
          </div>
          <div className="obsl-pk-art-meta">
            {previewSkinName && <small>{previewSkinName}</small>}
            <b>{previewHero || 'Chưa chọn tướng'}</b>
            <span>
              {currentLane ? (
                <>
                  <LaneIcon lane={currentLane.key} />
                  {currentLane.long}
                </>
              ) : (
                'Chưa chọn đường'
              )}
            </span>
          </div>
        </aside>
      </div>
    </section>
  )
}
