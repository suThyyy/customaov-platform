import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SearchX } from 'lucide-react'
import { EmptyState } from '../../components/domain/EmptyState'
import { Button } from '../../components/ui/Button'
import { FilterChips } from '../../components/ui/FilterChips'
import { Card } from '../../components/ui/primitives'
import { loadBadges, loadItems, loadRunes, loadSpells } from '../../game-data'
import { cn } from '../../lib/cn'
import { normalizeVi } from '../../lib/text'
import { inputClass } from './shared'
import { WikiPage } from './WikiPage'

interface Entry { id: string; name: string; image: string; description: string | null; group?: string; tier?: number; note?: string }
interface Kind { title: string; intro: string; search: string; group?: string; load: () => Promise<Entry[]> }

const ROMAN = ['', 'I', 'II', 'III'], RUNE = { do: 'Đỏ', tim: 'Tím', xanh: 'Xanh' } as const
const KINDS = {
  items: {
    title: 'Trang bị', intro: 'Chỉ số, hiệu ứng và giá của từng trang bị.', search: 'Tìm trang bị', group: 'Loại trang bị',
    load: async () => (await loadItems()).sort((a, b) => b.price - a.price).map(item => ({ ...item, note: `${item.price.toLocaleString('vi-VN')} vàng` })),
  },
  runes: {
    title: 'Ngọc', intro: 'Chỉ số của ngọc đỏ, tím và xanh ở ba cấp.', search: 'Tìm ngọc', group: 'Màu ngọc',
    load: async () => (await loadRunes()).sort((a, b) => b.tier - a.tier).map(rune => ({ ...rune, group: RUNE[rune.color] })),
  },
  badges: {
    title: 'Phù hiệu', intro: 'Công dụng của phù hiệu trong bốn nhánh.', search: 'Tìm phù hiệu', group: 'Nhánh phù hiệu',
    load: async () => (await loadBadges()).map(badge => ({ ...badge, group: badge.branch, note: badge.effect })),
  },
  spells: {
    title: 'Phép bổ trợ', intro: 'Công dụng và thời gian hồi của phép bổ trợ.', search: 'Tìm phép bổ trợ',
    load: async () => (await loadSpells()).map(spell => ({ ...spell, note: spell.cooldown ? `Hồi ${spell.cooldown} giây` : undefined })),
  },
} satisfies Record<string, Kind>

/** "Nội tại duy nhất – Tên: mô tả." reads better with its name in bold. */
function Line({ text }: { text: string }) {
  const named = /^((?:Nội tại|Kích hoạt)[^:]*:)(.*)$/s.exec(text)
  return <p>{named ? <><strong className="font-semibold text-fg">{named[1]}</strong>{named[2]}</> : text}</p>
}

export function Catalog({ kind }: { kind: keyof typeof KINDS }) {
  const config: Kind = KINDS[kind]
  const [params, setParams] = useSearchParams()
  const [entries, setEntries] = useState<Entry[] | null>(null), [failed, setFailed] = useState(false), [attempt, retry] = useState(0)
  useEffect(() => {
    let current = true
    KINDS[kind].load().then(rows => { if (current) setEntries(rows) }, () => { if (current) setFailed(true) })
    return () => { current = false }
  }, [kind, attempt])
  const groups = [...new Set(entries?.flatMap(entry => entry.group ?? []))], tiers = [...new Set(entries?.flatMap(entry => entry.tier ?? []))].sort()
  const query = params.get('q') ?? '', group = groups.find(g => g === params.get('group')) ?? 'all', tier = tiers.map(String).find(t => t === params.get('tier')) ?? 'all'
  const update = (key: string, value: string) => setParams(old => { const next = new URLSearchParams(old); if (value && value !== 'all') next.set(key, value); else next.delete(key); return next }, { replace: true, preventScrollReset: true })
  const wanted = normalizeVi(query.trim())
  const shown = entries?.filter(entry => (group === 'all' || entry.group === group) && (tier === 'all' || String(entry.tier) === tier) && normalizeVi(`${entry.name} ${entry.note ?? ''}`).includes(wanted))

  return <WikiPage title={config.title} description={config.intro}>
    {failed ? <div role="alert" className="flex flex-wrap items-center gap-3"><p>Chưa tải được dữ liệu.</p><Button variant="outline" size="lg" onClick={() => { setFailed(false); retry(n => n + 1) }}>Thử lại</Button></div>
      : !shown ? <p role="status" className="text-fg-muted">Đang tải dữ liệu…</p> : <>
        <div className="grid min-w-0 gap-3">
          <input type="search" aria-label={config.search} placeholder={config.search} className={`${inputClass} md:w-72`} value={query} onChange={e => update('q', e.target.value)} />
          {groups.length > 1 && <FilterChips label={config.group!} value={group} onChange={id => update('group', id)} options={[{ id: 'all', label: 'Tất cả' }, ...groups.map(id => ({ id, label: id }))]} />}
          {tiers.length > 1 && <FilterChips label="Cấp" value={tier} onChange={id => update('tier', id)} options={[{ id: 'all', label: 'Mọi cấp' }, ...tiers.map(t => ({ id: String(t), label: `Cấp ${ROMAN[t]}` }))]} />}
        </div>
        <p role="status" className="text-sm text-fg-muted">{shown.length} mục</p>
        {shown.length ? <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {shown.map(entry => <li key={entry.id} className="min-w-0"><Card className="flex h-full gap-4 p-4">
            <img src={entry.image} alt="" width={56} height={56} loading="lazy" decoding="async" className={cn('size-14 shrink-0 object-contain', kind === 'spells' ? 'rounded-full' : 'rounded-btn')} />
            <div className="min-w-0"><h2 className="text-base font-semibold">{entry.name}</h2>
              <p className="text-xs text-gold">{[entry.group, entry.tier && `Cấp ${ROMAN[entry.tier]}`, entry.note].filter(Boolean).join(' · ')}</p>
              <div className="mt-2 grid gap-1 text-sm leading-relaxed text-fg-muted">{(entry.description ?? 'Chưa có mô tả.').split('\n').map((line, i) => <Line key={i} text={line} />)}</div></div>
          </Card></li>)}
        </ul> : <EmptyState icon={<SearchX size={28} />} title="Không tìm thấy mục nào" description="Thử tên khác hoặc bỏ bộ lọc." action={<Button variant="outline" size="lg" onClick={() => setParams({}, { replace: true })}>Bỏ bộ lọc</Button>} />}
      </>}
  </WikiPage>
}
