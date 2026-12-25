import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, within } from '@testing-library/react'
import type { GameLane } from '../api/supabase/series'
import { DEFAULT_CONFIG, type DraftConfig } from '../live-draft/order'
import { act as draftAct, createLiveDraft, undoLast, viewOfDraft, type DraftView, type LiveDraft } from '../live-draft/state'
import type { QuickPickPlayer } from '../components/domain/quick-pick/quickPickLogic'
import { HEROES } from '../game-data'
import { Presentation, Stage } from './Presentation'
import type { Feed, Frame, Player } from './model'

const LANES_ORDER: GameLane[] = ['top', 'jungle', 'mid', 'adc', 'support']
const HERO_POOL = HEROES.slice(0, 24).map(h => h.catalogName ?? h.name)

const QUICK_PLAYERS: QuickPickPlayer[] = (['a', 'b'] as const).flatMap(side =>
  [1, 2, 3, 4, 5].map(slot => ({
    id: `${side}${slot}`,
    name: `${side === 'a' ? 'Xanh' : 'Đỏ'} ${slot}`,
    side,
    slot,
  })),
)

function makePlayers(heroes: (string | null)[] = HERO_POOL.slice(0, 10)): Player[] {
  return QUICK_PLAYERS.map((p, index) => ({
    name: p.name,
    side: p.side,
    hero: heroes[index] ?? null,
    lane: heroes[index] ? LANES_ORDER[index % 5] : null,
  }))
}

function makeFrame(patch: Partial<Frame> = {}): Frame {
  return {
    a: { name: 'Đội Xanh' },
    b: { name: 'Đội Đỏ' },
    number: 1,
    format: 'BO3',
    score: '0 – 0',
    wins: { a: 0, b: 0 },
    players: makePlayers(),
    ...patch,
  }
}

function makeFeed(patch: Partial<Feed> = {}): Feed {
  return {
    revision: 1,
    game: 'g1',
    current: makeFrame(),
    results: new Map(),
    artSeed: 'room',
    artTurn: 1,
    ...patch,
  }
}

function makeResult(feed: Feed, winner: 'a' | 'b' = 'a', patch: Partial<Frame> = {}): Frame {
  return {
    ...feed.current,
    winner,
    title: 'CHIẾN THẮNG',
    score: winner === 'a' ? '1 – 0' : '0 – 1',
    ...patch,
  }
}

function makeDraftState(steps: number, cfg: Partial<DraftConfig> = {}): LiveDraft {
  let state = createLiveDraft('g1', { ...DEFAULT_CONFIG, mode: 'turns', ...cfg }, 1000)
  for (let i = 0; i < steps; i++) {
    const view = viewOfDraft(state, QUICK_PLAYERS, [], { blueSide: 'a' })
    if (!view.turn) break
    state = draftAct(state, { kind: view.turn.kind, tone: view.turn.tone, hero: HERO_POOL[i] }, {
      players: QUICK_PLAYERS,
      blueSide: 'a',
      now: 1000 + i * 1000,
    })
  }
  return state
}

function toView(state: LiveDraft): DraftView {
  return viewOfDraft(state, QUICK_PLAYERS, [], { blueSide: 'a' })
}

const sceneOf = (root: HTMLElement) => root.querySelector('main')?.dataset.scene
const shownHeroes = (root: HTMLElement) => Array.from(root.querySelectorAll('.lb-scene .st-cap > span'), el => el.textContent)
const navLabels = (root: HTMLElement) => Array.from(root.querySelectorAll('nav button'), b => b.textContent)

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Tự chuyển cảnh và cảnh cấm chọn', () => {
  it('tự chuyển đúng từng bước: bắt đầu -> cấm chọn -> chốt đội hình -> kết quả -> ván mới', () => {
    const root = document.createElement('div')
    const f1 = makeFeed({ revision: 1, game: 'g1' })
    const view = render(<Stage root={root} feed={f1} draft={null} locked={false} />)

    expect(sceneOf(root)).toBe('1')
    expect(within(root).queryByRole('button', { name: 'Cấm chọn · B' })).toBeNull()
    expect(within(root).getByRole('button', { name: 'Tự chuyển · A' }).getAttribute('aria-pressed')).toBe('true')

    // Bước 2a: draft từ không có thành có -> sang cảnh B, nút B nằm giữa Chờ và Mở trận.
    const d1 = toView(makeDraftState(1))
    view.rerender(<Stage root={root} feed={f1} draft={d1} locked={false} />)
    expect(sceneOf(root)).toBe('b')
    expect(root.querySelector('.ds-stage')).not.toBeNull()
    expect(root.querySelector('.ds-last-name')?.textContent).toBe(HERO_POOL[0])
    const labels = navLabels(root)
    expect(labels.indexOf('Cấm chọn · B')).toBe(labels.indexOf('Chờ · 1') + 1)
    expect(labels.indexOf('Mở trận · 2')).toBe(labels.indexOf('Cấm chọn · B') + 1)
    expect(labels.indexOf('Kết quả · 3')).toBe(labels.indexOf('Mở trận · 2') + 1)

    // Cảnh cấm chọn luôn theo bản draft mới nhất, không đóng băng.
    const d2 = toView(makeDraftState(2))
    view.rerender(<Stage root={root} feed={f1} draft={d2} locked={false} />)
    expect(sceneOf(root)).toBe('b')
    expect(root.querySelector('.ds-last-name')?.textContent).toBe(HERO_POOL[1])

    // Bước 3: locked từ false thành true -> sang cảnh 2.
    view.rerender(<Stage root={root} feed={f1} draft={toView(makeDraftState(10))} locked={true} />)
    expect(sceneOf(root)).toBe('2')
    expect(root.querySelector('.op-scene')).not.toBeNull()

    // Bước 4: ván đang chiếu vừa có kết quả -> sang cảnh 3.
    const r1 = makeFeed({
      revision: 2,
      game: 'g1',
      current: f1.current,
      results: new Map([['g1', makeResult(f1, 'a')]]),
    })
    view.rerender(<Stage root={root} feed={r1} draft={toView(makeDraftState(10))} locked={true} />)
    expect(sceneOf(root)).toBe('3')
    expect(root.querySelectorAll('.rs-scene .st-strip')).toHaveLength(5)

    // Sang chuẩn bị giữa ván (game = undefined): giữ cảnh 3, không giật về cảnh 1.
    const prep = makeFeed({
      revision: 3,
      game: undefined,
      current: makeFrame({ number: 2, players: [] }),
      results: r1.results,
    })
    view.rerender(<Stage root={root} feed={prep} draft={null} locked={false} />)
    expect(sceneOf(root)).toBe('3')

    // Bước 1: feed.game đổi sang ván mới chưa có kết quả -> về cảnh 1.
    const f2 = makeFeed({
      revision: 4,
      game: 'g2',
      current: makeFrame({ number: 2, score: '1 – 0' }),
      results: r1.results,
    })
    view.rerender(<Stage root={root} feed={f2} draft={null} locked={false} />)
    expect(sceneOf(root)).toBe('1')
  })

  it('draft.turn từ null thành có lượt thì tự sang cảnh cấm chọn', () => {
    const root = document.createElement('div')
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const doneState = makeDraftState(10)
    const doneView = toView(doneState)
    expect(doneView.turn).toBeNull()

    const f1 = makeFeed({ revision: 1, game: 'g1' })
    const view = render(<Stage root={root} feed={f1} draft={doneView} locked={false} />)
    expect(sceneOf(root)).toBe('b')

    now.mockReturnValue(2000)
    fireEvent.keyDown(window, { key: '2' })
    expect(sceneOf(root)).toBe('2')

    const undoneView = toView(undoLast(doneState, 2000))
    expect(undoneView.turn).not.toBeNull()
    view.rerender(<Stage root={root} feed={f1} draft={undoneView} locked={false} />)
    expect(sceneOf(root)).toBe('b')
  })

  it('chốt đội hình rồi mở lại sửa rồi chốt lần nữa: cảnh 2 phát lại với đội hình mới', () => {
    const root = document.createElement('div')
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const f1 = makeFeed({ revision: 1, game: 'g1', current: makeFrame({ players: makePlayers(HERO_POOL.slice(0, 10)) }) })
    const view = render(<Stage root={root} feed={f1} draft={null} locked={false} />)

    view.rerender(<Stage root={root} feed={f1} draft={null} locked={true} />)
    expect(sceneOf(root)).toBe('2')
    now.mockReturnValue(2000)
    fireEvent.keyDown(window, { key: ' ' })
    expect(root.querySelector('.lb-scene')).not.toBeNull()

    // Mở chốt và sửa tướng đầu tiên.
    const editedHeroes = [HERO_POOL[15], ...HERO_POOL.slice(1, 10)]
    const f2 = makeFeed({ revision: 2, game: 'g1', current: makeFrame({ players: makePlayers(editedHeroes) }) })
    view.rerender(<Stage root={root} feed={f2} draft={null} locked={false} />)

    // Chốt lại: phát lại từ màn mở trận và mang đội hình mới.
    now.mockReturnValue(3000)
    view.rerender(<Stage root={root} feed={f2} draft={null} locked={true} />)
    expect(sceneOf(root)).toBe('2')
    expect(root.querySelector('.op-scene')).not.toBeNull()
    now.mockReturnValue(4000)
    fireEvent.keyDown(window, { key: ' ' })
    expect(shownHeroes(root)).toContain(HERO_POOL[15])
    expect(shownHeroes(root)).not.toContain(HERO_POOL[0])
  })

  it('chốt trước khi feed kịp nhận đủ 10 tướng thì cảnh 2 tự cập nhật theo', () => {
    const root = document.createElement('div')
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const partialHeroes = [...HERO_POOL.slice(0, 9), null]
    const fPartial = makeFeed({
      revision: 1,
      game: 'g1',
      current: makeFrame({ players: makePlayers(partialHeroes) }),
    })
    const view = render(<Stage root={root} feed={fPartial} draft={null} locked={false} />)

    view.rerender(<Stage root={root} feed={fPartial} draft={null} locked={true} />)
    expect(sceneOf(root)).toBe('2')
    now.mockReturnValue(2000)
    fireEvent.keyDown(window, { key: ' ' })
    expect(shownHeroes(root)).not.toContain(HERO_POOL[9])
    const board = root.querySelector('.lb-scene')

    // Tướng thứ 10 về ngay sau khi chốt.
    const fFull = makeFeed({
      revision: 2,
      game: 'g1',
      current: makeFrame({ players: makePlayers(HERO_POOL.slice(0, 10)) }),
    })
    view.rerender(<Stage root={root} feed={fFull} draft={null} locked={true} />)
    expect(sceneOf(root)).toBe('2')
    expect(root.querySelector('.lb-scene')).toBe(board)
    expect(shownHeroes(root)).toContain(HERO_POOL[9])
  })

  it('chốt khi feed chưa kịp có cặp tướng nào, rồi 10 tướng về sau vẫn chạy đủ intro', () => {
    vi.useFakeTimers()
    const root = document.createElement('div')
    const fEmpty = makeFeed({
      revision: 1,
      game: 'g1',
      current: makeFrame({ players: makePlayers(Array(10).fill(null)) }),
    })
    const view = render(<Stage root={root} feed={fEmpty} draft={null} locked={false} />)

    view.rerender(<Stage root={root} feed={fEmpty} draft={null} locked={true} />)
    expect(sceneOf(root)).toBe('2')
    expect(root.querySelector('.op-scene')).not.toBeNull()

    const fFull = makeFeed({
      revision: 2,
      game: 'g1',
      current: makeFrame({ players: makePlayers(HERO_POOL.slice(0, 10)) }),
    })
    view.rerender(<Stage root={root} feed={fFull} draft={null} locked={true} />)
    expect(root.querySelector('.op-scene')).not.toBeNull()
    act(() => { vi.advanceTimersByTime(19_000) })
    expect(root.querySelector('.dl-scene')?.textContent).toContain(HERO_POOL[4])
    act(() => { vi.advanceTimersByTime(1_100) })
    expect(root.querySelector('.lb-scene')).not.toBeNull()
  })

  it('host bấm tay sang cảnh khác không bị vẽ lại hay poll kéo về, tự chuyển không bị giới hạn 300ms nuốt mất', () => {
    const root = document.createElement('div')
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const f1 = makeFeed({ revision: 1, game: 'g1' })
    const d1 = toView(makeDraftState(1))
    const view = render(<Stage root={root} feed={f1} draft={d1} locked={false} />)
    expect(sceneOf(root)).toBe('b')

    // Host bấm tay về 1 trong lúc đang cấm chọn.
    fireEvent.keyDown(window, { key: '1' })
    expect(sceneOf(root)).toBe('1')

    // Poll và cập nhật lượt cấm chọn kế tiếp không kéo về B.
    const d2 = toView(makeDraftState(2))
    const fPoll = makeFeed({ revision: 2, game: 'g1' })
    view.rerender(<Stage root={root} feed={fPoll} draft={d2} locked={false} />)
    expect(sceneOf(root)).toBe('1')

    // Ngay trong 300ms sau lần bấm tay (t=1050), đổi bước locked=true vẫn tự chuyển sang 2.
    now.mockReturnValue(1050)
    view.rerender(<Stage root={root} feed={fPoll} draft={d2} locked={true} />)
    expect(sceneOf(root)).toBe('2')

    // Có kết quả -> sang 3, host bấm tay về 2 -> poll tiếp không kéo lại 3.
    const r1 = makeFeed({
      revision: 3,
      game: 'g1',
      current: fPoll.current,
      results: new Map([['g1', makeResult(fPoll, 'a')]]),
    })
    view.rerender(<Stage root={root} feed={r1} draft={d2} locked={true} />)
    expect(sceneOf(root)).toBe('3')

    now.mockReturnValue(2000)
    fireEvent.keyDown(window, { key: '2' })
    expect(sceneOf(root)).toBe('2')

    // Bấm tay trong vòng 300ms vẫn bị chặn.
    now.mockReturnValue(2100)
    fireEvent.keyDown(window, { key: '3' })
    expect(sceneOf(root)).toBe('2')

    // Poll thêm khi đã có kết quả không kéo về 3.
    const rPoll = makeFeed({ ...r1, revision: 4 })
    view.rerender(<Stage root={root} feed={rPoll} draft={d2} locked={true} />)
    expect(sceneOf(root)).toBe('2')
  })

  it('tắt tự chuyển bằng phím A lưu localStorage và chặn mọi lần tự đổi cảnh', () => {
    const root = document.createElement('div')
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const f1 = makeFeed({ revision: 1, game: 'g1' })
    const view = render(<Stage root={root} feed={f1} draft={null} locked={false} />)

    const autoBtn = () => within(root).getByRole('button', { name: 'Tự chuyển · A' })
    expect(autoBtn().getAttribute('aria-pressed')).toBe('true')

    fireEvent.keyDown(window, { key: 'a' })
    expect(autoBtn().getAttribute('aria-pressed')).toBe('false')
    expect(localStorage.getItem('customaov.stage.auto')).toBe('off')

    // Không tự chuyển khi có draft, chốt, có kết quả, hay sang ván mới.
    const d1 = toView(makeDraftState(1))
    view.rerender(<Stage root={root} feed={f1} draft={d1} locked={false} />)
    expect(sceneOf(root)).toBe('1')

    view.rerender(<Stage root={root} feed={f1} draft={d1} locked={true} />)
    expect(sceneOf(root)).toBe('1')

    const r1 = makeFeed({ revision: 2, game: 'g1', results: new Map([['g1', makeResult(f1, 'a')]]) })
    view.rerender(<Stage root={root} feed={r1} draft={d1} locked={true} />)
    expect(sceneOf(root)).toBe('1')

    // Mở lại cửa sổ mới: vẫn nhớ tắt tự chuyển và đứng ở cảnh 1 dù đã có kết quả.
    view.unmount()
    const root2 = document.createElement('div')
    const view2 = render(<Stage root={root2} feed={r1} draft={d1} locked={true} />)
    expect(within(root2).getByRole('button', { name: 'Tự chuyển · A' }).getAttribute('aria-pressed')).toBe('false')
    expect(sceneOf(root2)).toBe('1')

    // Bật lại bằng nút A: nhớ lại trong localStorage, không tự nhảy ngược cho bước cũ.
    now.mockReturnValue(2000)
    fireEvent.click(within(root2).getByRole('button', { name: 'Tự chuyển · A' }))
    expect(within(root2).getByRole('button', { name: 'Tự chuyển · A' }).getAttribute('aria-pressed')).toBe('true')
    expect(localStorage.getItem('customaov.stage.auto')).toBe('on')
    expect(sceneOf(root2)).toBe('1')

    // Bước đổi kế tiếp (ván mới) lại hoạt động bình thường.
    const f2 = makeFeed({ revision: 3, game: 'g2', results: r1.results })
    view2.rerender(<Stage root={root2} feed={f2} draft={d1} locked={false} />)
    expect(sceneOf(root2)).toBe('1')
    view2.rerender(<Stage root={root2} feed={f2} draft={d1} locked={true} />)
    expect(sceneOf(root2)).toBe('2')
  })

  it('mở giữa chừng khi bật tự chuyển vào đúng cảnh cho cả bốn bước', () => {
    const f1 = makeFeed({ revision: 1, game: 'g1' })
    const d1 = toView(makeDraftState(2))
    const r1 = makeFeed({ revision: 2, game: 'g1', results: new Map([['g1', makeResult(f1, 'b')]]) })

    // 1. Chưa cấm chọn, chưa chốt, chưa kết quả -> cảnh 1.
    const root1 = document.createElement('div')
    render(<Stage root={root1} feed={f1} draft={null} locked={false} />)
    expect(sceneOf(root1)).toBe('1')
    cleanup()

    // 2. Đang cấm chọn -> cảnh B.
    const rootB = document.createElement('div')
    render(<Stage root={rootB} feed={f1} draft={d1} locked={false} />)
    expect(sceneOf(rootB)).toBe('b')
    expect(rootB.querySelector('.ds-stage')).not.toBeNull()
    cleanup()

    // 3. Đã chốt đội hình (dù vẫn còn draft) -> cảnh 2 và bắt đầu từ overview.
    const root2 = document.createElement('div')
    render(<Stage root={root2} feed={f1} draft={d1} locked={true} />)
    expect(sceneOf(root2)).toBe('2')
    expect(root2.querySelector('.op-scene')).not.toBeNull()
    cleanup()

    // 4. Đã có kết quả -> cảnh 3.
    const root3 = document.createElement('div')
    render(<Stage root={root3} feed={r1} draft={d1} locked={true} />)
    expect(sceneOf(root3)).toBe('3')
    expect(root3.querySelectorAll('.rs-scene .st-strip')).toHaveLength(5)
  })

  it('phím mũi tên và dấu cách đi theo đúng thứ tự các bước, có cảnh cấm chọn ở giữa', () => {
    const root = document.createElement('div')
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const f1 = makeFeed({ revision: 1, game: 'g1' })
    const r1 = makeFeed({ revision: 2, game: 'g1', results: new Map([['g1', makeResult(f1, 'a')]]) })
    const d1 = toView(makeDraftState(2))
    localStorage.setItem('customaov.stage.auto', 'off')

    render(<Stage root={root} feed={r1} draft={d1} locked={false} />)
    expect(sceneOf(root)).toBe('1')

    let t = 1000
    const press = (key: string) => {
      t += 500
      now.mockReturnValue(t)
      fireEvent.keyDown(window, { key })
    }

    press('ArrowRight')
    expect(sceneOf(root)).toBe('b')
    press(' ')
    expect(sceneOf(root)).toBe('2')
    expect(root.querySelector('.op-scene')).not.toBeNull()
    // Ở cảnh 2 đang chạy intro: phím cách/phải bỏ qua intro trước, bấm lần nữa mới sang 3.
    press('ArrowRight')
    expect(sceneOf(root)).toBe('2')
    expect(root.querySelector('.lb-scene')).not.toBeNull()
    press('ArrowRight')
    expect(sceneOf(root)).toBe('3')
    press('ArrowRight')
    expect(sceneOf(root)).toBe('1')

    press('ArrowLeft')
    expect(sceneOf(root)).toBe('3')
    press('ArrowLeft')
    expect(sceneOf(root)).toBe('2')
    press('ArrowLeft')
    expect(sceneOf(root)).toBe('b')
    press('ArrowLeft')
    expect(sceneOf(root)).toBe('1')

    // Phím số và phím B nhảy thẳng.
    for (const key of ['2', 'b', '3', '1'] as const) {
      press(key)
      expect(sceneOf(root)).toBe(key)
      const main = root.querySelector('.st-stage > :last-child, .ds-stage')
      press('r')
      expect(sceneOf(root)).toBe(key)
      expect(root.querySelector('.st-stage > :last-child, .ds-stage')).not.toBe(main)
    }
  })

  it('giữa hai ván không mở lại đội hình ván trước, nhưng Chờ và Kết quả vẫn dùng được', () => {
    const root = document.createElement('div')
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    let t = 1000
    const press = (key: string) => {
      t += 500
      now.mockReturnValue(t)
      fireEvent.keyDown(window, { key })
    }
    const lineupButton = () => within(root).getByRole<HTMLButtonElement>('button', { name: 'Mở trận · 2' })
    const f1 = makeFeed({ revision: 1, game: 'g1' })
    const results = new Map([['g1', makeResult(f1, 'a')]])
    const view = render(<Stage root={root} feed={{ ...f1, revision: 2, results }} draft={null} locked={true} />)
    expect(sceneOf(root)).toBe('3')

    // Ván vừa xong vẫn là ván hiện tại: xem lại đội hình được.
    press('2')
    expect(sceneOf(root)).toBe('2')
    press('3')

    const prep = makeFeed({ revision: 3, game: undefined, current: makeFrame({ number: 2, players: [] }), results, artTurn: 2 })
    view.rerender(<Stage root={root} feed={prep} draft={null} locked={false} />)
    expect(sceneOf(root)).toBe('3')
    expect(lineupButton().disabled).toBe(true)
    press('2')
    expect(sceneOf(root)).toBe('3')
    press('ArrowLeft')
    expect(sceneOf(root)).toBe('1')
    press('ArrowRight')
    expect(sceneOf(root)).toBe('1')
    press('3')
    expect(sceneOf(root)).toBe('3')

    // Ván mới bắt đầu: Mở trận là đội hình của ván mới.
    const heroes = [HERO_POOL[15], ...HERO_POOL.slice(1, 10)]
    const f2 = makeFeed({ revision: 4, game: 'g2', current: makeFrame({ number: 2, players: makePlayers(heroes) }), results, artTurn: 2 })
    view.rerender(<Stage root={root} feed={f2} draft={null} locked={false} />)
    expect(sceneOf(root)).toBe('1')
    expect(lineupButton().disabled).toBe(false)
    press('2')
    press(' ')
    expect(shownHeroes(root)).toContain(HERO_POOL[15])
  })

  it('đang đứng ở đội hình ván cũ thì phím 2 mở đội hình ván mới', () => {
    localStorage.setItem('customaov.stage.auto', 'off')
    localStorage.setItem('customaov.stage.intro', 'off')
    const root = document.createElement('div')
    const f1 = makeFeed({ revision: 1, game: 'g1' })
    const view = render(<Stage root={root} feed={f1} draft={null} locked={true} />)
    fireEvent.keyDown(window, { key: '2' })
    expect(shownHeroes(root)).toContain(HERO_POOL[0])
    const now = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000)
    const heroes = [HERO_POOL[15], ...HERO_POOL.slice(1, 10)]
    view.rerender(<Stage root={root} feed={makeFeed({ revision: 2, game: 'g2', current: makeFrame({ players: makePlayers(heroes) }) })} draft={null} locked={true} />)
    expect(shownHeroes(root)).toContain(HERO_POOL[0])
    fireEvent.keyDown(window, { key: '2' })
    expect(shownHeroes(root)).toContain(HERO_POOL[15])
    now.mockRestore()
  })

  it.each(['on', 'off'])('hủy ván đang chiếu đội hình thì về màn chờ, phát lại không dựng lại đội hình cũ (tự chuyển %s)', auto => {
    localStorage.setItem('customaov.stage.auto', auto)
    const root = document.createElement('div')
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const view = render(<Stage root={root} feed={makeFeed()} draft={null} locked={true} />)
    fireEvent.keyDown(window, { key: '2' })
    expect(sceneOf(root)).toBe('2')
    const cancelled = makeFeed({ revision: 2, game: undefined, current: makeFrame({ players: [] }) })
    view.rerender(<Stage root={root} feed={cancelled} draft={null} locked={false} />)
    expect(sceneOf(root)).toBe('1')
    now.mockReturnValue(9000)
    fireEvent.keyDown(window, { key: 'r' })
    expect(sceneOf(root)).toBe('1')
    expect(root.querySelector('.lb-scene')).toBeNull()
  })

  it('đang đứng ở kết quả ván cũ thì phím 3 mở kết quả ván vừa xong', () => {
    localStorage.setItem('customaov.stage.auto', 'off')
    const root = document.createElement('div')
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const f1 = makeFeed()
    const first = makeResult(f1, 'a')
    const view = render(<Stage root={root} feed={{ ...f1, results: new Map([['g1', first]]) }} draft={null} locked={true} />)
    fireEvent.keyDown(window, { key: '3' })
    expect(root.querySelector('.rs-scene')!.textContent).toContain('Ván 1')
    const f2 = makeFeed({ revision: 2, game: 'g2', current: makeFrame({ number: 2 }) })
    view.rerender(<Stage root={root} feed={{ ...f2, results: new Map([['g1', first], ['g2', makeResult(f2, 'b')]]) }} draft={null} locked={true} />)
    now.mockReturnValue(9000)
    fireEvent.keyDown(window, { key: '3' })
    expect(root.querySelector('.rs-scene')!.textContent).toContain('Ván 2')
  })

  it('mở lại cửa sổ vẫn đúng cặp tranh nền, ván sau đổi cả hai tranh, mã phòng không lọt ra màn chiếu', () => {
    const backgrounds = (feed: Feed) => {
      const root = document.createElement('div')
      const view = render(<Stage root={root} feed={feed} />)
      const images = Array.from(root.querySelectorAll('.op-scene img'), img => img.getAttribute('src'))
      expect(root.innerHTML).not.toContain('bi-mat')
      view.unmount()
      return images.filter(src => src !== null && /skins/.test(src))
    }
    const feed = makeFeed({ artSeed: 'bi-mat', artTurn: 3 })
    const first = backgrounds(feed)
    expect(first).toHaveLength(2)
    expect(backgrounds({ ...feed, revision: 9 })).toEqual(first)
    const next = backgrounds({ ...feed, artTurn: 4 })
    expect(next[0]).not.toBe(first[0])
    expect(next[1]).not.toBe(first[1])
  })

  it('nhà vô địch có màn riêng, thắng chung cuộc thường vẫn là màn kết quả', () => {
    for (const [title, shown] of [['NHÀ VÔ ĐỊCH', '.ch-scene'], ['CHIẾN THẮNG CHUNG CUỘC', '.rs-scene']]) {
      const root = document.createElement('div')
      const f1 = makeFeed({ revision: 1 })
      render(<Stage root={root} feed={{ ...f1, results: new Map([['g1', makeResult(f1, 'b', { title })]]) }} draft={null} locked={true} />)
      expect(root.querySelector('.st-stage')!.querySelectorAll('.ch-scene, .rs-scene')).toHaveLength(1)
      expect(root.querySelector(shown)).not.toBeNull()
      cleanup()
    }
  })

  it('không truyền draft và locked thì không có nút B, không có nút A và giữ nguyên hành vi cũ', () => {
    const root = document.createElement('div')
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const f1 = makeFeed({ revision: 1, game: 'g1' })
    const r1 = makeFeed({ revision: 2, game: 'g1', results: new Map([['g1', makeResult(f1, 'a')]]) })
    const view = render(<Stage root={root} feed={f1} />)

    expect(sceneOf(root)).toBe('1')
    expect(within(root).queryByRole('button', { name: 'Cấm chọn · B' })).toBeNull()
    expect(within(root).queryByRole('button', { name: 'Tự chuyển · A' })).toBeNull()

    // Phím A và B không làm gì.
    fireEvent.keyDown(window, { key: 'b' })
    expect(sceneOf(root)).toBe('1')
    now.mockReturnValue(2000)
    fireEvent.keyDown(window, { key: 'a' })
    expect(localStorage.getItem('customaov.stage.auto')).toBeNull()

    // Có kết quả cũng không tự đổi cảnh.
    view.rerender(<Stage root={root} feed={r1} />)
    expect(sceneOf(root)).toBe('1')

    // Mở giữa chừng với kết quả khi không truyền draft/locked vẫn bắt đầu ở cảnh 1.
    view.unmount()
    const root2 = document.createElement('div')
    render(<Stage root={root2} feed={r1} />)
    expect(sceneOf(root2)).toBe('1')
  })

  it('Presentation truyền draft và locked xuống Stage trong cửa sổ trình chiếu', () => {
    const f1 = makeFeed({ revision: 1, game: 'g1' })
    const d1 = toView(makeDraftState(1))
    const iframe = document.createElement('iframe')
    document.body.append(iframe)
    const stageRoot = iframe.contentDocument!.createElement('div')
    stageRoot.id = 'stage'
    iframe.contentDocument!.body.append(stageRoot)
    const child = {
      opener: window,
      closed: false,
      focus: vi.fn(),
      name: '',
      document: iframe.contentDocument,
      location: { pathname: '/presentation.html' },
    }
    vi.spyOn(window, 'open').mockImplementation((_url, name) => {
      child.name = String(name ?? '')
      return child as unknown as Window
    })

    const view = render(<Presentation room="auto-room" feed={f1} draft={d1} locked={false} />)
    fireEvent.click(within(view.container).getByRole('button', { name: 'Trình chiếu' }))
    fireEvent(window, new MessageEvent('message', {
      origin: location.origin,
      source: child as unknown as Window,
      data: 'customaov:stage-ready',
    }))
    expect(sceneOf(stageRoot)).toBe('b')

    view.rerender(<Presentation room="auto-room" feed={f1} draft={d1} locked={true} />)
    expect(sceneOf(stageRoot)).toBe('2')

    view.unmount()
    iframe.remove()
  })
})
