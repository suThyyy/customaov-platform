import { useCallback, useMemo, useState, type ChangeEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { platformAdmin, type AdminConfig } from '../../api/platformAdmin'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { Badge } from '../../components/ui/primitives'
import { Tabs } from '../../components/ui/Tabs'
import { useToast } from '../../context/AppContext'
import { RANK_CATALOG } from '../../features/quick-team/ranks'
import { normalizeVi } from '../../lib/text'
import { checkEntries, GAME_DATA, HERO_ROLES, same, type GameDataConfig, type GameDataKind, type GameEntry } from '../../platform/config'
import { HERO_ROLE } from '../../platform/heroes'
import { ConfigReady, DraftBar, DraftVersions, Versions } from './config'
import { useDraft, useDrafts } from './useDrafts'
import { InputError, planImport, typed, useLoad, type ImportPlan } from './shared'
import { ActionDialog, chip, Empty, Field, Head, input, list, Loadable, More, Note, row } from './ui'

type Tab = 'heroes' | 'ranks' | 'tiers' | 'files'
const TIERS: [string, string][] = [['1', 'Mạnh nhất'], ['2', 'Khá mạnh'], ['3', 'Trung bình'], ['4', 'Cơ bản'], ['5', 'Mới chơi']]
const badScore = (v: number) => !Number.isFinite(v) || typeof v !== 'number' || v < 0.5 || v > 100 || v % 0.5 !== 0

export function Catalog() {
  const [params, setParams] = useSearchParams(), asked = params.get('tab'), tab: Tab = asked === 'ranks' || asked === 'tiers' || asked === 'files' ? asked : 'heroes'
  const { draft, edit } = useDraft('catalog')
  return <>
    <Head title="Danh mục" description="Dữ liệu game dùng khi chọn tướng và chia đội." />
    <DraftBar k="catalog" />
    <Tabs<Tab> label="Loại danh mục" idPrefix="catalog" value={tab} onChange={t => setParams(t === 'heroes' ? {} : { tab: t }, { replace: true })} items={[{ id: 'heroes', label: 'Tướng' }, { id: 'ranks', label: 'Rank' }, { id: 'tiers', label: 'Tier' }, { id: 'files', label: 'Trang bị, ngọc, phép' }]} />
    <div id="catalog-panel" role="tabpanel" aria-labelledby={`catalog-tab-${tab}`} className="min-w-0 space-y-6">
      {tab === 'files' ? <Files /> : <ConfigReady k="catalog">{draft && <>
        {tab === 'heroes' && <Heroes />}
        {tab === 'ranks' && <section className="space-y-3"><p className="text-fg-muted">Điểm dùng khi chia đội theo rank. Đổi điểm chỉ ảnh hưởng lần chia sau.</p>
          <ul className="grid gap-x-8 rounded-card bg-surface px-4 sm:grid-cols-2 xl:grid-cols-3">{RANK_CATALOG.map(([id, name], i) => { const v = draft.ranks[id], bad = badScore(v) || i > 0 && v < draft.ranks[RANK_CATALOG[i - 1][0]]; return <li key={id} className="border-b border-line py-2"><Score label={name} bad={bad} value={v} onChange={n => edit(d => ({ ...d, ranks: { ...d.ranks, [id]: n } }))} /></li> })}</ul></section>}
        {tab === 'tiers' && <section className="space-y-3"><p className="text-fg-muted">Điểm dùng khi chia đội theo Tier. Tier 1 phải cao điểm nhất.</p>
          <ul className={list}>{TIERS.map(([k, name]) => { const v = draft.tiers[k], bad = badScore(v) || k !== '1' && v > draft.tiers[Number(k) - 1]; return <li key={k} className="px-4 py-2"><Score label={`Tier ${k}`} hint={name} bad={bad} value={v} onChange={n => edit(d => ({ ...d, tiers: { ...d.tiers, [k]: n } }))} /></li> })}</ul></section>}
        <DraftVersions k="catalog" /></>}</ConfigReady>}
    </div>
  </>
}
function Score({ label, hint, bad, value, onChange }: { label: string; hint?: string; bad: boolean; value: number; onChange: (v: number) => void }) {
  return <label className="flex items-center justify-between gap-3"><span><strong className="font-medium">{label}</strong>{hint && <span className="block text-fg-muted">{hint}</span>}</span>
    <span className="w-24"><input type="number" inputMode="decimal" min={0.5} max={100} step={0.5} className={`${input} text-right`} aria-invalid={bad} value={value} onChange={e => onChange(typed(e.target.value))} /></span></label>
}

const ALL = 'Tất cả', HIDDEN = 'Tạm ẩn', STEP = 24
function Heroes() {
  const { draft, published, edit } = useDraft('catalog'), { heroes: base, reload } = useDrafts()
  const [query, setQuery] = useState(''), [filter, setFilter] = useState(ALL), [shown, setShown] = useState(STEP), [adding, setAdding] = useState(false), { notify } = useToast()
  const { off, add } = draft!
  const all = useMemo(() => [...(base ?? []).map(name => ({ name, role: HERO_ROLE.get(name) ?? '' })), ...add].sort((a, b) => a.name.localeCompare(b.name, 'vi')), [base, add])
  const q = normalizeVi(query.trim()), found = all.filter(h => (filter === ALL || (filter === HIDDEN ? off.includes(h.name) : h.role === filter)) && normalizeVi(h.name).includes(q))
  const live = new Set(published!.value.add.map(h => h.name)), toggle = (name: string) => edit(d => ({ ...d, off: d.off.includes(name) ? d.off.filter(h => h !== name) : [...d.off, name].sort() }))
  if (!base) return <div className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-surface p-4"><p>Chưa tải được danh sách tướng.</p><Button variant="outline" size="lg" onClick={() => void reload('catalog')}>Tải lại</Button></div>
  return <section className="space-y-4">
    <div className="flex flex-wrap items-end gap-3"><div className="min-w-0 flex-1 basis-56"><Field label="Tìm tướng"><input type="search" className={input} value={query} onChange={e => { setQuery(e.target.value); setShown(STEP) }} placeholder="Gõ không dấu cũng được" autoComplete="off" /></Field></div><Button size="lg" variant="outline" onClick={() => setAdding(true)}>Thêm tướng</Button></div>
    <div role="group" aria-label="Lọc tướng" className="flex flex-wrap gap-2">{[ALL, ...HERO_ROLES, HIDDEN].map(r => <button key={r} type="button" className={chip} aria-pressed={filter === r} onClick={() => { setFilter(r); setShown(STEP) }}>{r}</button>)}</div>
    <p className="text-fg-muted">{found.length} tướng</p>
    {found.length ? <ul className="grid gap-x-8 rounded-card bg-surface px-4 sm:grid-cols-2 xl:grid-cols-3">{found.slice(0, shown).map(h => { const hidden = off.includes(h.name), draftOnly = add.some(x => x.name === h.name) && !live.has(h.name); return <li key={h.name} className="flex min-w-0 items-center justify-between gap-2 border-b border-line py-2">
      <span className="min-w-0"><strong className={hidden ? 'break-words text-fg-muted line-through' : 'break-words'}>{h.name}</strong><span className="block text-xs text-fg-muted">{hidden ? 'Tạm ẩn' : h.role}</span></span>
      {draftOnly ? <Button size="lg" variant="ghost" className="text-danger" aria-label={`Bỏ ${h.name} khỏi bản nháp`} onClick={() => edit(d => ({ ...d, add: d.add.filter(x => x.name !== h.name), off: d.off.filter(x => x !== h.name) }))}>Bỏ</Button>
        : <Button size="lg" variant="ghost" aria-label={`${hidden ? 'Hiện lại' : 'Tạm ẩn'} ${h.name}`} onClick={() => toggle(h.name)}>{hidden ? 'Hiện lại' : 'Tạm ẩn'}</Button>}</li> })}</ul>
      : <div className={list}><Empty>Không có tướng nào khớp.</Empty></div>}
    <More total={found.length} shown={Math.min(shown, found.length)} loading={false} onMore={() => setShown(found.length)} />
    <p className="text-xs text-fg-muted">Tạm ẩn thì tướng không chọn được và không bị xếp ngẫu nhiên. Ván cũ vẫn giữ tên tướng.</p>
    {adding && <AddHero taken={all.map(h => h.name)} onClose={() => setAdding(false)} onAdd={h => { edit(d => ({ ...d, add: [...d.add, h] })); setQuery(h.name); setFilter(ALL); notify(`Đã thêm ${h.name} vào bản nháp.`) }} />}
  </section>
}
function AddHero({ taken, onClose, onAdd }: { taken: string[]; onClose: () => void; onAdd: (h: { name: string; role: string }) => void }) {
  const [name, setName] = useState(''), [role, setRole] = useState(HERO_ROLES[0])
  return <ActionDialog title="Thêm tướng" confirm="Thêm vào bản nháp" onClose={onClose} onRun={() => {
    const clean = name.trim().replace(/\s+/g, ' ')
    if (!clean) throw new InputError('Nhập tên tướng.')
    if (taken.some(h => normalizeVi(h) === normalizeVi(clean))) throw new InputError('Tướng này đã có trong danh mục.')
    onAdd({ name: clean, role })
  }}><Field label="Tên tướng" hint="Kiểm tra kỹ chính tả. Ván đấu lưu theo tên này nên không sửa lại được sau khi áp dụng."><input className={input} maxLength={40} autoComplete="off" data-autofocus value={name} onChange={e => setName(e.target.value)} /></Field>
    <Field label="Vai trò"><select className={input} value={role} onChange={e => setRole(e.target.value)}>{HERO_ROLES.map(r => <option key={r}>{r}</option>)}</select></Field></ActionDialog>
}

/* ----------------------------- JSON catalogues ----------------------------- */

const KINDS = Object.keys(GAME_DATA) as GameDataKind[]
function countChanges(from: GameDataConfig, to: GameDataConfig) {
  return <ul className="space-y-1 rounded-btn bg-surface-2 p-3">{KINDS.filter(k => !same(from[k], to[k])).map(k => <li key={k}>{GAME_DATA[k]}: {from[k].length} mục thành {to[k].length} mục</li>)}</ul>
}
function Files() {
  const data = useLoad<AdminConfig<'gamedata'>>(useCallback(() => platformAdmin.config('gamedata'), []))
  const [plan, setPlan] = useState<ImportPlan | null>(null), [errors, setErrors] = useState<string[]>([]), closeErrors = useCallback(() => setErrors([]), []), { notify } = useToast()
  const pick = (kind: GameDataKind, current: GameEntry[]) => async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 1024 * 1024) return setErrors(['File lớn quá 1 MB.'])
    let parsed: unknown
    try { parsed = JSON.parse((await file.text()).replace(/^\uFEFF/, '')) } catch { return setErrors(['File không phải JSON hợp lệ.']) }
    const wrong = checkEntries(kind, parsed)
    if (wrong.length) return setErrors(wrong)
    const next = planImport(kind, current, parsed as GameEntry[]), tooMany = checkEntries(kind, next.merged)
    if (tooMany.length) return setErrors(tooMany)
    if (!next.added && !next.changed) return setErrors(['File này không có gì khác với dữ liệu đang dùng.'])
    setPlan(next)
  }
  return <Loadable from={data}>{config => <>
    <Note warn>Các danh mục này chưa hiện ở màn nào của web. Dữ liệu nhập ở đây được lưu sẵn cho màn tra cứu sau này.</Note>
    <p className="text-fg-muted">Nhập bằng file JSON, mỗi mục cần <code>id</code> và <code>name</code>. Mục trùng <code>id</code> được cập nhật, không mục nào bị xóa.</p>
    <ul className={list}>{KINDS.map(kind => <li key={kind} className={row}><div><strong>{GAME_DATA[kind]}</strong> {config.value[kind].length === 0 && <Badge>Chưa nhập</Badge>}<p className="text-fg-muted">{config.value[kind].length} mục đã nhập</p></div>
      <label className="relative inline-flex min-h-11 cursor-pointer items-center rounded-btn border border-line-strong px-4 font-semibold focus-within:outline-3 focus-within:outline-team-blue hover:bg-surface-2">Nhập file<span className="sr-only"> {GAME_DATA[kind]}</span><input type="file" accept=".json,application/json" className="absolute inset-0 cursor-pointer opacity-0" onChange={e => void pick(kind, config.value[kind])(e)} /></label></li>)}</ul>
    <Versions config={config} describe={countChanges} onRollback={async (to, why) => { try { return await platformAdmin.rollbackConfig('gamedata', config.version, to, why) } finally { void data.reload() } }} />
    {plan && <ActionDialog title={`Nhập file ${GAME_DATA[plan.kind].toLowerCase()}`} confirm="Áp dụng" reason onClose={() => setPlan(null)} onRun={async why => {
      try { await platformAdmin.applyConfig('gamedata', config.version, { ...config.value, [plan.kind]: plan.merged }, why); notify(`Đã cập nhật ${GAME_DATA[plan.kind].toLowerCase()}.`) }
      catch (e) { void data.reload(); if ((e as { code?: string }).code === 'config_changed') throw new InputError('Có người vừa nhập bản khác. Đóng hộp này rồi chọn lại file.'); throw e }
      void data.reload()
    }}><ul className="space-y-1 rounded-btn bg-surface-2 p-3"><li className="text-success">Thêm {plan.added} mục</li><li className="text-gold">Sửa {plan.changed} mục</li><li>Giữ nguyên {plan.kept} mục, không xóa mục nào</li></ul></ActionDialog>}
    {errors.length > 0 && <Modal open onClose={closeErrors} title="Chưa nhập được" placement="sheet"><p>Chưa có gì thay đổi. Sửa file rồi chọn lại:</p><ul className="my-4 max-h-72 space-y-2 overflow-y-auto rounded-btn bg-surface-2 p-3">{errors.slice(0, 20).map((e, i) => <li key={i}>{e}</li>)}{errors.length > 20 && <li>Và {errors.length - 20} lỗi khác.</li>}</ul><div className="flex justify-end"><Button size="lg" variant="outline" onClick={closeErrors}>Đóng</Button></div></Modal>}
  </>}</Loadable>
}
