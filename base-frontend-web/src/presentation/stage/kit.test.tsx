import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { getHeroPortrait, getHeroStage } from '../../broadcast/v2/lineup/heroArt'
import { HEROES } from '../../game-data'
import type { Frame, Player } from '../model'
import { FitText, HeroArt, ScoreText, StageCanvas, Strip, TeamMark, gameLabel, laneName, squad } from './kit'

const player = (patch: Partial<Player> = {}): Player => ({ name: 'An', side: 'a', hero: 'Yena', lane: 'mid', ...patch })
const frame = (patch: Partial<Frame> = {}): Frame =>
  ({ a: { name: 'Xanh' }, b: { name: 'Đỏ' }, number: 3, format: 'BO5', players: [], ...patch })

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('co khung 1920x1080 theo cạnh chật hơn và theo cửa sổ khi đổi cỡ', () => {
  const win = Object.assign(new EventTarget(), { innerWidth: 960, innerHeight: 1080 }) as unknown as Window & { innerHeight: number }
  const { container } = render(<StageCanvas win={win}><p>cảnh</p></StageCanvas>)
  const stage = container.querySelector<HTMLElement>('.st-stage')!
  expect(stage.style.transform).toBe('scale(0.5) translate(-50%, -50%)')
  win.innerHeight = 270
  act(() => { win.dispatchEvent(new Event('resize')) })
  expect(stage.style.transform).toBe('scale(0.25) translate(-50%, -50%)')
})

it('ghi số ván, bỏ phần thể thức khi đánh từng ván', () => {
  expect(gameLabel(frame())).toBe('Ván 3 / BO5')
  expect(gameLabel(frame({ format: 'Từng ván' }))).toBe('Ván 3')
})

it('xếp người theo đường, chưa rõ đường thì đứng cuối', () => {
  const players = [player({ name: '1', lane: null }), player({ name: '2', lane: 'support' }), player({ name: '3', lane: 'top' }),
    player({ name: '4', side: 'b' }), player({ name: '5', lane: 'top' })]
  expect(squad(frame({ players }), 'a').map(p => p.name)).toEqual(['3', '5', '2', '1'])
  expect(players[0].name).toBe('1')
  expect([laneName('top'), laneName('top', true), laneName(null)]).toEqual(['Caesar', 'Đường Caesar', ''])
})

it('tách tỉ số bằng gạch vàng, không có tỉ số thì không vẽ gì', () => {
  const { container, rerender } = render(<ScoreText score="2 – 1" />)
  expect(container.textContent).toBe('2–1')
  expect(container.querySelector('i')?.textContent).toBe('–')
  rerender(<ScoreText />)
  expect(container.innerHTML).toBe('')
})

it('logo lỗi hoặc không phải http thì về biểu tượng của bên', () => {
  const { container, rerender } = render(<TeamMark side="a" team={{ name: 'A', logo: 'https://cdn.test/a.png' }} className="x" />)
  const image = container.querySelector('img')!
  expect(image.className).toContain('x')
  expect(image.getAttribute('referrerpolicy')).toBe('no-referrer')
  fireEvent.error(image)
  expect(container.querySelector('svg.x')).not.toBeNull()
  rerender(<TeamMark side="a" team={{ name: 'A', logo: 'javascript:alert(1)' }} />)
  expect(container.querySelector('img')).toBeNull()
})

describe('HeroArt', () => {
  const src = (root: Element) => root.querySelector('img:not(.st-blur)')?.getAttribute('src')

  it('lần lượt thử ảnh người chơi, tranh lớn, chân dung, avatar rồi mới tới chữ', () => {
    const { container } = render(<HeroArt player={player({ photo: 'https://cdn.test/p.jpg', avatar: 'https://cdn.test/v.jpg' })} />)
    const fail = () => fireEvent.error(container.querySelector('img:not(.st-blur)')!)
    expect(src(container)).toBe('https://cdn.test/p.jpg')
    fail()
    expect(src(container)).toBe(getHeroStage('Yena')!.src)
    fail()
    expect(src(container)).toBe(getHeroPortrait('Yena'))
    expect(container.querySelectorAll('.st-noart img')).toHaveLength(2)
    fail()
    expect(src(container)).toBe('https://cdn.test/v.jpg')
    fail()
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toBe('Yena')
  })

  it('chưa chọn tướng thì ghi chữ, ô nhỏ thì để trống vì không đủ chỗ', () => {
    const { container, rerender } = render(<HeroArt player={player({ hero: null })} />)
    expect(container.textContent).toBe('Chưa chọn tướng')
    rerender(<HeroArt player={player({ hero: null })} faceSize={96} />)
    expect(container.textContent).toBe('')
    expect(container.querySelector<HTMLElement>('.st-noart')!.style.getPropertyValue('--fw')).toBe('96px')
  })

  it('mọi tướng trong danh mục đều có hình', () => {
    for (const hero of HEROES) {
      const { container, unmount } = render(<HeroArt player={player({ hero: hero.catalogName ?? hero.name })} />)
      expect(container.querySelector('img'), hero.id).not.toBeNull()
      unmount()
    }
  })
})

it('dải tranh giữ độ nghiêng theo chiều cao, dải đầu có cạnh trái thẳng', () => {
  const { container } = render(<><Strip player={player()} left={0} width={190} height={1080} order={2} first artTop={150} />
    <Strip player={player({ side: 'b', hero: null })} left={690} width={246} height={912} order={0} /></>)
  const [first, second] = container.querySelectorAll<HTMLElement>('.st-strip')
  expect(first.style.width).toBe('264px')
  expect(['--k', '--k0', '--at', '--i'].map(name => first.style.getPropertyValue(name))).toEqual(['80px', '0px', '150px', '2'])
  expect(second.style.width).toBe('308px')
  expect(second.style.getPropertyValue('--k0')).toBe('')
  expect(second.dataset.side).toBe('b')
  expect(second.querySelector('.st-cap')?.textContent).toBe('AnChưa chọn tướng')
})

it('dải hẹp dời tranh để thấy mặt, tranh chưa có số đo thì giữ điểm căn chung', () => {
  const focus = (hero: string, left = 0) => {
    const { container, unmount } = render(<Strip player={player({ hero })} left={left} width={190} height={1080} order={0} artTop={150} />)
    const position = container.querySelector('img')!.style.objectPosition
    unmount()
    return position
  }
  // Mặt Krixi ở 54.5% bề ngang tranh.
  expect(focus('Krixi')).toBe('54% 20%')
  // Dải cuối thò ra ngoài khung 1920 thì mặt lùi sang trái, vào phần còn thấy.
  expect(focus('Krixi', 1734)).toBe('56% 20%')
  expect(focus('Heino')).toBe(getHeroStage('Heino')!.position)
})

describe('FitText', () => {
  /** jsdom không dàn trang: giả lập chữ cao bằng hai lần cỡ chữ, từ dài nhất rộng `letters` lần cỡ chữ. */
  function layout(letters: number, width: number) {
    const size = (el: HTMLElement) => parseFloat(getComputedStyle(el).fontSize)
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) { return size(this) * 2 })
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.style.overflowWrap === 'anywhere' ? width : Math.max(width, size(this) * letters)
    })
  }
  const ui = (text: string) => <><style>{'.big{font-size:100px}'}</style><FitText as="p" className="big" maxHeight={150}>{text}</FitText></>

  it('nhỏ lại tới khi vừa chiều cao và tính lại từ cỡ gốc khi đổi chữ', () => {
    layout(1, 1000)
    const { container, rerender } = render(ui('Tên dài'))
    const el = container.querySelector<HTMLElement>('p')!
    expect(el.style.fontSize).toBe('74px')
    vi.restoreAllMocks()
    layout(1, 1000)
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(10)
    rerender(ui('An'))
    expect(el.style.fontSize).toBe('')
  })

  it('một từ quá dài thì thu nhỏ trước, hết cỡ mới ngắt giữa từ', () => {
    layout(20, 200)
    const { container } = render(ui('HoàngTửBóngĐêm99'))
    const el = container.querySelector<HTMLElement>('p')!
    expect(el.style.overflowWrap).toBe('anywhere')
    expect(parseFloat(el.style.fontSize)).toBeLessThan(58)
    expect(parseFloat(el.style.fontSize)).toBeGreaterThanOrEqual(22)
  })
})
