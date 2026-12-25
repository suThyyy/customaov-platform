import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, SearchX } from 'lucide-react'
import { getHeroPortrait, getHeroSkinName, getHeroSplash, getHeroStage } from '../../broadcast/v2/lineup/heroArt'
import { searchHeroes } from '../../broadcast/v2/lineup/heroSearch'
import { EmptyState } from '../../components/domain/EmptyState'
import { Button, ButtonLink } from '../../components/ui/Button'
import { FilterChips } from '../../components/ui/FilterChips'
import { Card } from '../../components/ui/primitives'
import { HEROES, loadHero, type HeroDetail } from '../../game-data'
import { HERO_ROLES, inputClass } from './shared'
import { WikiPage } from './WikiPage'

const BY_NAME = new Map(HEROES.map(hero => [hero.name, hero]))
const NAMES = HEROES.map(hero => hero.name)

export function HeroList() {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? '', role = HERO_ROLES.find(r => r === params.get('role')) ?? 'all'
  const update = (key: string, value: string) => setParams(old => { const next = new URLSearchParams(old); if (value) next.set(key, value); else next.delete(key); return next }, { replace: true, preventScrollReset: true })
  const heroes = searchHeroes(NAMES, query).map(found => BY_NAME.get(found.name)!).filter(hero => role === 'all' || hero.role === role)
  return <WikiPage variant="discover" title="Bách khoa tướng" description={`${HEROES.length} tướng Liên Quân, vai trò và bộ chiêu.`}>
    <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,280px)_minmax(0,1fr)] md:items-center">
      <input type="search" aria-label="Tìm tướng" placeholder="Tìm tướng" className={inputClass} value={query} onChange={e => update('q', e.target.value)} />
      <FilterChips label="Lọc vai trò" value={role} onChange={id => update('role', id === 'all' ? '' : id)} options={[{ id: 'all', label: 'Tất cả' }, ...HERO_ROLES.map(id => ({ id, label: id }))]} />
    </div>
    <p role="status" className="text-sm text-fg-muted">{heroes.length} tướng</p>
    {heroes.length ? <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
      {heroes.map(hero => <li key={hero.id} className="min-w-0">
        <Link to={`/wiki/heroes/${hero.id}`} className="group block overflow-hidden rounded-card border border-line bg-surface transition-colors hover:border-gold">
          <span className="block aspect-square overflow-hidden bg-surface-3">{getHeroPortrait(hero.name) && <img src={getHeroPortrait(hero.name)!} alt="" width={160} height={160} loading="lazy" decoding="async" className="size-full object-cover transition-transform group-hover:scale-105" />}</span>
          <span className="grid gap-0.5 p-2"><strong className="truncate text-sm" title={hero.name}>{hero.name}</strong><span className="text-xs text-fg-muted">{hero.role}</span></span>
        </Link>
      </li>)}
    </ul> : <EmptyState icon={<SearchX size={28} />} title="Không tìm thấy tướng" description="Thử tên khác hoặc bỏ bộ lọc vai trò." action={<Button variant="outline" size="lg" onClick={() => setParams({}, { replace: true })}>Bỏ bộ lọc</Button>} />}
  </WikiPage>
}

export function HeroPage() {
  const { heroId = '' } = useParams()
  const index = HEROES.findIndex(hero => hero.id === heroId), hero = HEROES[index]
  const [loaded, setLoaded] = useState<{ id: string; skills: HeroDetail['skills'] | null } | null>(null), [attempt, retry] = useState(0)
  useEffect(() => {
    let current = true
    loadHero(heroId).then(detail => { if (current && detail) setLoaded({ id: heroId, skills: detail.skills }) }, () => { if (current) setLoaded({ id: heroId, skills: null }) })
    return () => { current = false }
  }, [heroId, attempt])
  if (!hero) return <EmptyState as="h1" className="my-8 min-h-60" icon={<SearchX size={28} />} title="Không tìm thấy tướng" action={<ButtonLink to="/wiki/heroes" size="lg">Xem tất cả tướng</ButtonLink>} />
  const portrait = getHeroPortrait(hero.name), stage = getHeroSplash(hero.name) ? getHeroStage(hero.name) : null, skin = getHeroSkinName(hero.name)
  const before = HEROES[index - 1], after = HEROES[index + 1], detail = loaded?.id === heroId ? loaded : null
  return <WikiPage title={hero.name} description={hero.role} leading={portrait && <img src={portrait} alt="" width={72} height={72} className="size-[72px] rounded-card object-cover" />}>
    <div className={stage ? 'grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : 'grid min-w-0 gap-6'}>
      {stage && <figure className="overflow-hidden rounded-card border border-line bg-surface">
        <img src={stage.src} alt={`${hero.name}${skin ? `, trang phục ${skin}` : ''}`} className="aspect-video w-full object-cover" style={{ objectPosition: stage.position }} />
        {skin && <figcaption className="px-4 py-2 text-sm text-fg-muted">Trang phục {skin}</figcaption>}
      </figure>}
      <section aria-labelledby="skills" className="grid min-w-0 gap-3">
        <h2 id="skills" className="text-lg font-semibold">Bộ chiêu</h2>
        {!detail && <p role="status" className="text-fg-muted">Đang tải bộ chiêu…</p>}
        {detail && !detail.skills && <div role="alert" className="flex flex-wrap items-center gap-3"><p>Chưa tải được bộ chiêu.</p><Button variant="outline" size="lg" onClick={() => { setLoaded(null); retry(n => n + 1) }}>Thử lại</Button></div>}
        {detail?.skills?.map(skill => <Card key={skill.id} className="flex gap-4 p-4">
          <img src={skill.image} alt="" width={56} height={56} loading="lazy" className="size-14 shrink-0 rounded-btn bg-surface-3 object-cover" />
          <div className="min-w-0"><p className="text-xs font-semibold text-gold">{skill.type}</p><h3 className="text-base font-semibold">{skill.name}</h3>
            <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-fg-muted">{skill.description ?? 'Chưa có mô tả.'}</p></div>
        </Card>)}
      </section>
    </div>
    <nav aria-label="Tướng khác" className="flex flex-wrap justify-between gap-2">
      {before ? <ButtonLink to={`/wiki/heroes/${before.id}`} variant="outline" size="lg" leftIcon={<ChevronLeft size={18} aria-hidden />}>{before.name}</ButtonLink> : <span />}
      {after && <ButtonLink to={`/wiki/heroes/${after.id}`} variant="outline" size="lg" rightIcon={<ChevronRight size={18} aria-hidden />}>{after.name}</ButtonLink>}
    </nav>
  </WikiPage>
}
