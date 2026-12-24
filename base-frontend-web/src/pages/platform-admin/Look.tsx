import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { adminErrorText, platformAdmin } from '../../api/platformAdmin'
import { readPublicAsset } from '../../api/platformPublic'
import defaultLogo from '../../brand/customaov.svg'
import { MotionArt } from '../../components/domain/MotionArt'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Tabs } from '../../components/ui/Tabs'
import { cn } from '../../lib/cn'
import { ART_PAGES, HOME_BLOCKS, httpsLink, type ArtPage, type HomeBlock, type UiConfig } from '../../platform/config'
import { artOf, skinName, SKIN_VIDEOS, SKINS } from '../../platform/skins'
import { contrastChecks, inkOf, PRESETS, type Preset } from '../../platform/theme'
import { ConfigReady, DraftBar, DraftVersions } from './config'
import { useDraft } from './useDrafts'
import { Field, Head, input, list, row, Switch } from './ui'

type Tab = 'brand' | 'art' | 'home' | 'footer'
type Edit = (change: Partial<UiConfig>) => void

export function Look() {
  const [params, setParams] = useSearchParams(), asked = params.get('tab'), tab: Tab = asked === 'art' || asked === 'home' || asked === 'footer' ? asked : 'brand'
  const { draft, edit } = useDraft('ui'), [page, setPage] = useState<ArtPage>('landing')
  const set: Edit = change => edit(d => ({ ...d, ...change }))
  return <>
    <Head title="Giao diện" description="Đổi logo, màu, nền và chữ. Người chơi chưa thấy gì cho tới khi bạn áp dụng." />
    <DraftBar k="ui" />
    <Tabs<Tab> label="Mục giao diện" idPrefix="look" value={tab} onChange={t => { setPage('landing'); setParams(t === 'brand' ? {} : { tab: t }, { replace: true }) }} items={[{ id: 'brand', label: 'Thương hiệu và màu' }, { id: 'art', label: 'Nền từng trang' }, { id: 'home', label: 'Trang chủ' }, { id: 'footer', label: 'Chân trang' }]} />
    <ConfigReady k="ui">{draft && <>
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div id="look-panel" role="tabpanel" aria-labelledby={`look-tab-${tab}`} className="min-w-0 space-y-6">
          {tab === 'brand' && <BrandTab ui={draft} set={set} />}
          {tab === 'art' && <ArtTab ui={draft} set={set} page={page} onPage={setPage} />}
          {tab === 'home' && <HomeTab ui={draft} set={set} />}
          {tab === 'footer' && <FooterTab ui={draft} set={set} />}
        </div>
        <section aria-label="Xem trước" className="min-w-0 space-y-3 lg:sticky lg:top-20"><h2 className="text-base font-semibold">Xem trước</h2><Preview ui={draft} page={page} /></section>
      </div>
      <DraftVersions k="ui" /></>}</ConfigReady>
  </>
}

/* --------------------------------- Brand -------------------------------- */

const readBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(file)
})
const decodes = (file: File) => new Promise<boolean>(resolve => {
  const url = URL.createObjectURL(file), image = new Image(), done = (ok: boolean) => { URL.revokeObjectURL(url); resolve(ok) }
  image.onload = () => done(image.naturalWidth > 0 && image.naturalWidth <= 4096 && image.naturalHeight <= 4096)
  image.onerror = () => done(false)
  image.src = url
})
function BrandTab({ ui, set }: { ui: UiConfig; set: Edit }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const upload = async (file?: File) => {
    if (!file) return
    setError('')
    if (!['image/png', 'image/webp'].includes(file.type) || file.size > 1024 * 1024) return setError('Chọn ảnh PNG hoặc WebP, tối đa 1 MB.')
    setBusy(true)
    try {
      if (!await decodes(file)) return setError('Ảnh bị hỏng hoặc lớn hơn 4096 px.')
      set({ logo: await platformAdmin.uploadAsset(file.type, await readBase64(file)) })
    } catch (e) { setError(adminErrorText(e)) } finally { setBusy(false) }
  }
  return <>
    <section className="space-y-2"><h2 className="text-base font-semibold">Logo</h2>
      <div className="flex flex-wrap items-center gap-2"><label className={cn('relative inline-flex min-h-11 cursor-pointer items-center rounded-btn border border-line-strong px-4 font-semibold focus-within:outline-3 focus-within:outline-team-blue hover:bg-surface-2', busy && 'opacity-50')}>{busy ? 'Đang tải lên…' : 'Tải ảnh lên'}
        <input type="file" accept="image/png,image/webp" disabled={busy} className="absolute inset-0 cursor-pointer opacity-0" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; void upload(file) }} /></label>
        {ui.logo && <Button size="lg" variant="ghost" onClick={() => set({ logo: '' })}>Dùng logo mặc định</Button>}<span className="text-xs text-fg-muted">PNG hoặc WebP, tối đa 1 MB</span></div>
      {error && <p role="alert" className="text-danger">{error}</p>}</section>
    <section className="space-y-3"><h2 className="text-base font-semibold">Bộ giao diện</h2><div role="group" aria-label="Bộ giao diện" className="grid grid-cols-2 gap-2 sm:grid-cols-4">{(Object.keys(PRESETS) as Preset[]).map(k => { const p = PRESETS[k]; return <button key={k} type="button" aria-pressed={ui.preset === k} onClick={() => set({ preset: k, accent: p.accent })} className="rounded-btn border border-line p-2 text-left font-semibold aria-pressed:border-gold aria-pressed:ring-1 aria-pressed:ring-gold">
      <span aria-hidden className="mb-2 flex h-11 overflow-hidden rounded-btn">{[p.bg, p.surface, p.surface2, p.accent].map(c => <span key={c} className="flex-1" style={{ background: c }} />)}</span>{p.name}</button> })}</div></section>
    <Field label="Màu nhấn" hint="Dùng cho nút chính, tiêu đề và link."><input type="color" value={ui.accent} onChange={e => set({ accent: e.target.value.toLowerCase() })} className="block h-11 w-16 cursor-pointer rounded-btn border border-line-strong bg-surface-2 p-1" /></Field>
    <section className="space-y-3"><h2 className="text-base font-semibold">Độ dễ đọc</h2><ul className="space-y-2 rounded-card bg-surface p-4">{contrastChecks(ui).map(([name, v]) => <li key={name} className="flex justify-between gap-3"><span>{name}</span><span className={v < 4.5 ? 'text-danger' : 'text-success'}>{v.toFixed(1)}:1 {v < 4.5 ? 'Khó đọc' : 'Đạt'}</span></li>)}</ul></section>
    <section className="space-y-3"><h2 className="text-base font-semibold">Giao diện sự kiện</h2><div className="space-y-3 rounded-card bg-surface p-4">
      <Switch label="Tết Đinh Mùi 2027" hint="Dùng bộ Tết trong thời gian này, hết hạn tự về bộ đang chọn." checked={ui.evOn} onChange={evOn => set({ evOn })} />
      {ui.evOn && <div className="grid gap-3 sm:grid-cols-2"><Field label="Từ ngày"><input type="date" className={input} value={ui.evFrom} onChange={e => set({ evFrom: e.target.value })} /></Field><Field label="Đến hết ngày"><input type="date" className={input} value={ui.evTo} onChange={e => set({ evTo: e.target.value })} /></Field></div>}</div></section>
  </>
}

/* ---------------------------------- Art --------------------------------- */

/** OBS giữ ảnh tĩnh, các trang còn lại chạy video khi nền có bản động. */
const movesOn = (page: ArtPage) => page !== 'obs-wait'
const isClip = (path: string) => Boolean(SKIN_VIDEOS[path])
const CLIPS = Object.keys(SKINS).filter(isClip), STILLS = Object.keys(SKINS).filter(path => !isClip(path))

function ArtTab({ ui, set, page, onPage }: { ui: UiConfig; set: Edit; page: ArtPage; onPage: (p: ArtPage) => void }) {
  const [open, setOpen] = useState(false), close = useCallback(() => setOpen(false), [])
  const choose = (path: string) => { const art = { ...ui.art }; if (!path || path === artOf(page).path) delete art[page]; else art[page] = path; set({ art }); close() }
  const current = artOf(page, ui.art[page]).path
  const group = (name: string, paths: string[]) => <section className="space-y-2"><h3 className="font-semibold">{name}</h3>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{paths.map(path => <button key={path} type="button" aria-pressed={path === current} onClick={() => choose(path)} className="overflow-hidden rounded-btn border border-line bg-surface-2 text-left text-xs aria-pressed:ring-2 aria-pressed:ring-gold">
      <img src={SKINS[path]} alt="" loading="lazy" className="h-24 w-full object-cover object-top" /><span className="block p-2">{skinName(path)}</span></button>)}</div></section>
  return <>
    <ul className={list}>{ART_PAGES.map(([id, name]) => { const { path } = artOf(id, ui.art[id]); return <li key={id} className={row}>
      <div className="flex min-w-0 items-center gap-3"><img src={SKINS[path]} alt="" loading="lazy" className="h-11 w-16 shrink-0 rounded-btn object-cover object-top" /><div className="min-w-0"><strong className="break-words">{name}</strong><p className="break-words text-fg-muted">{skinName(path)}{ui.art[id] ? '' : ' (mặc định)'}</p></div></div>
      <Button size="lg" variant="outline" aria-label={`Đổi nền ${name}`} onClick={() => { onPage(id); setOpen(true) }}>Đổi nền</Button></li> })}</ul>
    <p className="text-xs text-fg-muted">Tranh Liên Quân thuộc Garena và đang ghi là chỉ để tham khảo. Cần xác nhận quyền sử dụng trước khi hiện trên web thật.</p>
    <Modal open={open} onClose={close} title={`Nền trang ${ART_PAGES.find(p => p[0] === page)?.[1]}`} placement="sheet" className="md:max-w-3xl">
      <div className="max-h-[60dvh] space-y-4 overflow-y-auto p-1">
        {!movesOn(page) && <p className="text-fg-muted">Màn chờ OBS chỉ hiện ảnh tĩnh, chọn video thì lấy khung hình đầu.</p>}
        {group('Video động', CLIPS)}{group('Ảnh tĩnh', STILLS)}</div>
      {ui.art[page] && <div className="mt-4"><Button size="lg" variant="ghost" onClick={() => choose('')}>Dùng nền mặc định</Button></div>}</Modal>
  </>
}

/* ------------------------------ Home, footer ----------------------------- */

function Text({ label, max, value, onChange, area, placeholder, bad }: { label: string; max: number; value: string; onChange: (v: string) => void; area?: boolean; placeholder?: string; bad?: boolean }) {
  const props = { className: input, maxLength: max, value, placeholder, 'aria-invalid': bad || undefined }
  return <Field label={label} hint={`${value.length}/${max} ký tự`}>{area ? <textarea rows={3} {...props} onChange={e => onChange(e.target.value)} /> : <input {...props} onChange={e => onChange(e.target.value)} />}</Field>
}
function HomeTab({ ui, set }: { ui: UiConfig; set: Edit }) {
  const move = (i: number, by: number) => { const blocks = [...ui.blocks];[blocks[i], blocks[i + by]] = [blocks[i + by], blocks[i]]; set({ blocks }) }
  const show = (b: HomeBlock, on: boolean) => set({ hide: on ? ui.hide.filter(x => x !== b) : [...ui.hide, b].sort() })
  return <>
    <Text label="Tiêu đề" max={40} value={ui.title} bad={!ui.title.trim()} onChange={title => set({ title })} />
    <Text label="Phần chữ nhấn" max={40} value={ui.gold} onChange={gold => set({ gold })} />
    <Text label="Mô tả" max={160} area value={ui.desc} onChange={desc => set({ desc })} />
    <Text label="Chữ trên nút chính" max={24} value={ui.cta} bad={!ui.cta.trim()} onChange={cta => set({ cta })} />
    <section className="space-y-3"><h2 className="text-base font-semibold">Các khối bên dưới</h2><ul className={list}>{ui.blocks.map((b, i) => { const name = HOME_BLOCKS[b], hidden = ui.hide.includes(b); return <li key={b} className={row}>
      <strong className={hidden ? 'text-fg-muted' : undefined}>{name}{hidden && ' (đang ẩn)'}</strong>
      <span className="flex items-center gap-2"><Button size="lg" variant="ghost" disabled={!i} aria-label={`Đưa ${name} lên`} onClick={() => move(i, -1)}>Lên</Button><Button size="lg" variant="ghost" disabled={i === ui.blocks.length - 1} aria-label={`Đưa ${name} xuống`} onClick={() => move(i, 1)}>Xuống</Button><Switch compact label={`Hiện ${name}`} checked={!hidden} onChange={on => show(b, on)} /></span></li> })}</ul></section>
  </>
}
function FooterTab({ ui, set }: { ui: UiConfig; set: Edit }) {
  return <>
    <Text label="Giới thiệu ngắn" max={200} area value={ui.foot} onChange={foot => set({ foot })} />
    {([['discord', 'Discord', 'https://discord.gg/...'], ['facebook', 'Facebook', 'https://facebook.com/...'], ['youtube', 'YouTube', 'https://youtube.com/...']] as const).map(([k, name, hint]) => <Text key={k} label={`Link ${name}`} max={200} placeholder={hint} value={ui[k]} bad={Boolean(ui[k]) && !httpsLink(ui[k])} onChange={v => set({ [k]: v.trim() })} />)}
    <p className="text-xs text-fg-muted">Link để trống thì không hiện ở chân trang.</p>
  </>
}

/* -------------------------------- Preview ------------------------------- */

function useLogo(id: string): string {
  const [logo, setLogo] = useState({ id: '', url: '' })
  useEffect(() => {
    if (!id) return
    let active = true
    readPublicAsset(id).then(url => { if (active && url) setLogo({ id, url }) }, () => undefined)
    return () => { active = false }
  }, [id])
  return id && logo.id === id ? logo.url : defaultLogo
}
const BLOCK_TEXT: Record<HomeBlock, string> = { feat: 'Tham gia kèo, chia đội, giải đấu', how: 'Vào phòng, chia đội, lưu kết quả', rooms: 'Phòng đang chờ người chơi', comm: 'Cộng đồng và giải nổi bật' }
function Preview({ ui, page }: { ui: UiConfig; page: ArtPage }) {
  const p = PRESETS[ui.preset], logo = useLogo(ui.logo), art = artOf(page, ui.art[page]), home = page === 'landing', muted = { color: p.muted } as CSSProperties
  const bar = (children: ReactNode, last?: boolean) => <div className="flex items-center gap-2 px-4 py-3" style={{ background: p.surface, borderTop: last ? `1px solid ${p.line}` : undefined }}>{children}</div>
  return <div className="overflow-hidden rounded-card border border-line-strong text-xs" style={{ background: p.bg, color: p.fg }}>
    {bar(<><img src={logo} alt="" className="size-6 object-contain" /><strong>CustomAOV</strong><span className="ml-auto" style={{ color: ui.accent }}>Đăng nhập</span></>)}
    <div className="relative isolate grid min-h-52 content-center gap-3 p-4">
      <MotionArt path={art.path} motion={movesOn(page)} className="absolute inset-0 -z-10 size-full object-cover" style={{ objectPosition: art.mobile }} />
      <span aria-hidden className="absolute inset-0 -z-10" style={{ background: `linear-gradient(90deg, ${p.bg}, ${p.bg}cc 55%, transparent)` }} />
      <p className="font-display max-w-48 text-2xl font-bold break-words uppercase italic">{home ? <>{ui.title} <span style={{ color: ui.accent }}>{ui.gold}</span></> : ART_PAGES.find(x => x[0] === page)?.[1]}</p>
      {home && <><p className="max-w-52 break-words">{ui.desc}</p><span className="justify-self-start rounded-btn px-3 py-2 font-bold break-words" style={{ background: ui.accent, color: inkOf(ui.accent, ui.preset) }}>{ui.cta}</span></>}</div>
    {home && ui.blocks.filter(b => !ui.hide.includes(b)).map(b => <div key={b} className="mx-4 py-3" style={{ borderTop: `1px solid ${p.line}` }}><strong className="block">{HOME_BLOCKS[b]}</strong><span style={muted}>{BLOCK_TEXT[b]}</span></div>)}
    {bar(<div className="min-w-0 space-y-1" style={muted}><p className="break-words">{ui.foot}</p><p style={{ color: ui.accent }}>{([['Discord', ui.discord], ['Facebook', ui.facebook], ['YouTube', ui.youtube]] as const).filter(x => httpsLink(x[1])).map(x => x[0]).join(' · ')}</p></div>, true)}
  </div>
}
