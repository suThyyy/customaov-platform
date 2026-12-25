import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RoomV2Action, RoomV2Actor, RoomV2State } from '../../../api/roomModesTypes'
import { changeRoomModesDemo, createRoomModesDemo, emptyRoomModesDemo } from '../../../mocks/roomModes'
import {
  buildResultCard,
  buildResultFileName,
  drawResultCard,
  fitText,
  initialsOf,
  isSameOriginUrl,
  RESULT_DISCLAIMER,
  RESULT_IMAGE_HEIGHT,
  RESULT_IMAGE_WIDTH,
  shareOrDownloadResultImage,
} from './resultImage'

const HOST: RoomV2Actor = { id: 'HOST-USER-ID-8821', role: 'admin' }

function makeRoom(options: { bestOf?: 3 | 5 | 7 | null; name?: string } = {}) {
  const bestOf = options.bestOf === undefined ? 3 : options.bestOf
  let store = createRoomModesDemo(
    emptyRoomModesDemo(),
    HOST,
    {
      name: options.name ?? 'Phòng Đêm Thứ 6',
      roomMode: bestOf ? 'COMPETITIVE' : 'NORMAL',
      bestOf,
      access: 'private',
      playStyle: 'fun',
      splitTool: 'random',
    },
    'ROOM-SECRET-UUID-999',
  )
  const state = () => store.rooms['ROOM-SECRET-UUID-999']
  const act = (action: RoomV2Action) => {
    store = changeRoomModesDemo(store, HOST, 'ROOM-SECRET-UUID-999', state().version, crypto.randomUUID(), action)
  }
  for (let i = 1; i < 10; i += 1) act({ kind: 'add', name: `Người ${i}` })
  const start = () => {
    if (!state().preparation) act({ kind: 'prepare' })
    act({
      kind: 'lineup',
      preparationId: state().preparation!.id,
      players: state().currentPlayers.map((p, i) => ({
        member_id: p.member_id,
        team: i < 5 ? 'a' : 'b',
        skill_mode: 'random',
        skill_value: null,
        skill_score: null,
      })),
    })
    act({ kind: 'start', preparationId: state().preparation!.id })
    return state().games.at(-1)!
  }
  const confirm = (winner: 'a' | 'b' = 'a', matchId = '') => {
    act({ kind: 'confirm', gameId: state().games.at(-1)!.id, matchId, winner, confirm: true })
  }
  return { state, act, start, confirm }
}

function makeMockContext() {
  const texts: string[] = []
  const gradient = { addColorStop: vi.fn() }
  const ctx = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
    measureText: vi.fn((text: string) => {
      const sizeMatch = /(\d+)px/.exec(ctx.font)
      const size = sizeMatch ? Number(sizeMatch[1]) : 16
      return { width: [...text].length * size * 0.56 }
    }),
    fillText: vi.fn((text: string) => {
      texts.push(text)
    }),
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('buildResultCard', () => {
  it('whitelists fields and never leaks invite code, match id, lobby code, UID, or user/member ids', () => {
    const room = makeRoom({ bestOf: 3, name: 'Kèo Tối Thứ Sáu' })
    const game = room.start()
    room.act({ kind: 'assign', gameId: game.id, mode: 'automatic' })
    room.confirm('a', 'MATCH-SECRET-773104582210')

    const base = room.state()
    const polluted = structuredClone(base) as RoomV2State & Record<string, unknown>
    polluted.room.invite_code = 'INVITE-SECRET-7741'
    polluted.room.host_user_id = 'HOST-USER-ID-8821'
    polluted.lobby_code = 'LOBBY-CODE-482913'
    ;(polluted.room as unknown as Record<string, unknown>).ingame_room_code = 'INGAME-ROOM-919191'
    ;(polluted.games[0] as unknown as Record<string, unknown>).lobby_code = 'GAME-LOBBY-554433'
    polluted.members.forEach((m, i) => {
      m.user_id = `USER-ID-SECRET-${i + 100}`
      ;(m as unknown as Record<string, unknown>).game_uid = `UID-SECRET-${i + 500}`
      ;(m as unknown as Record<string, unknown>).uid = `RAW-UID-${i + 900}`
    })
    polluted.gamePlayers.forEach((p, i) => {
      ;(p as unknown as Record<string, unknown>).uid = `PLAYER-UID-${i + 700}`
      ;(p as unknown as Record<string, unknown>).user_id = `PLAYER-USER-${i + 800}`
    })

    const card = buildResultCard(polluted)
    expect(card).not.toBeNull()
    const serialized = JSON.stringify(card)

    const forbidden = [
      'ROOM-SECRET-UUID-999',
      'INVITE-SECRET-7741',
      'HOST-USER-ID-8821',
      'MATCH-SECRET-773104582210',
      'LOBBY-CODE-482913',
      'INGAME-ROOM-919191',
      'GAME-LOBBY-554433',
      'USER-ID-SECRET-',
      'UID-SECRET-',
      'RAW-UID-',
      'PLAYER-UID-',
      'PLAYER-USER-',
      base.games[0].id,
      base.games[0].series_id,
      ...base.members.map(m => m.id),
    ]
    for (const secret of forbidden) {
      expect(serialized).not.toContain(secret)
    }

    expect(card).toMatchObject({
      roomName: 'Kèo Tối Thứ Sáu',
      formatLabel: 'BO3',
      gameNo: 1,
      aborted: false,
      final: false,
      winner: 'a',
      winnerLabel: 'Đội Xanh',
      headline: 'Chiến thắng ván 1',
      seriesScore: { blue: 1, red: 0 },
      hasLineup: true,
      disclaimer: RESULT_DISCLAIMER,
      fileName: 'customaov-keo-toi-thu-sau-van-1.png',
    })
    expect(card!.teams.blue.players).toHaveLength(5)
    expect(card!.teams.red.players).toHaveLength(5)
    expect(card!.teams.blue.won).toBe(true)
    expect(card!.teams.red.won).toBe(false)
    expect(Object.keys(card!.teams.blue.players[0]).sort()).toEqual([
      'displayName',
      'hero',
      'laneKey',
      'laneLabel',
    ])
  })

  it('builds a completed BO3 series card and skips cancelled games', () => {
    const room = makeRoom({ bestOf: 3, name: 'Giải Cuối Tuần' })
    const g1 = room.start()
    room.act({ kind: 'assign', gameId: g1.id, mode: 'automatic' })
    room.confirm('a')

    const cancelled = room.start()
    room.act({ kind: 'cancel', gameId: cancelled.id })

    const g2 = room.start()
    room.act({ kind: 'assign', gameId: g2.id, mode: 'automatic' })
    room.confirm('b')

    const g3 = room.start()
    room.act({ kind: 'assign', gameId: g3.id, mode: 'automatic' })
    room.confirm('a')

    const card = buildResultCard(room.state())
    expect(card).toMatchObject({
      final: true,
      aborted: false,
      winner: 'a',
      headline: 'Chiến thắng chung cuộc',
      seriesScore: { blue: 2, red: 1 },
      gameNo: 3,
      fileName: 'customaov-giai-cuoi-tuan-van-3.png',
    })
    expect(card!.gameHistory).toEqual([
      { gameNo: 1, winner: 'a' },
      { gameNo: 2, winner: 'b' },
      { gameNo: 3, winner: 'a' },
    ])
  })

  it('uses series.best_of instead of next room.best_of when format changed after finishing', () => {
    const boRoom = makeRoom({ bestOf: 3, name: 'Kèo Đổi Thể Thức' })
    boRoom.start()
    boRoom.confirm('a')
    boRoom.start()
    boRoom.confirm('a')
    boRoom.act({ kind: 'format', roomMode: 'COMPETITIVE', bestOf: 5 })

    const boCard = buildResultCard(boRoom.state())
    expect(boCard).toMatchObject({
      formatLabel: 'BO3',
      bestOf: 3,
      final: true,
      winner: 'a',
      seriesScore: { blue: 2, red: 0 },
    })

    const normalRoom = makeRoom({ bestOf: null, name: 'Kèo Lên BO3' })
    normalRoom.start()
    normalRoom.confirm('b')
    normalRoom.act({ kind: 'format', roomMode: 'COMPETITIVE', bestOf: 3 })

    const switchedCard = buildResultCard(normalRoom.state())
    expect(switchedCard).toMatchObject({
      formatLabel: 'BO1',
      bestOf: 1,
      final: true,
      winner: 'b',
      seriesScore: { blue: 0, red: 1 },
      gameNo: 1,
    })
  })

  it('builds an undeclared single-game card with names only', () => {
    const room = makeRoom({ bestOf: null, name: 'Giao Hữu Đêm' })
    room.start()
    room.confirm('b')

    const card = buildResultCard(room.state())
    expect(card).toMatchObject({
      formatLabel: 'Từng ván',
      isSeries: false,
      seriesScore: null,
      winner: 'b',
      winnerLabel: 'Đội Đỏ',
      headline: 'Chiến thắng',
      hasLineup: false,
      fileName: 'customaov-giao-huu-dem-van-1.png',
    })
    expect(card!.teams.blue.players.every(p => p.hero === null && p.laneKey === null)).toBe(true)
    expect(card!.teams.red.won).toBe(true)
  })

  it('produces no fake winner and title "Loạt đấu đã dừng" for an aborted series', () => {
    const room = makeRoom({ bestOf: 3, name: 'Kèo BO3' })
    room.start()
    room.confirm('a')
    room.act({ kind: 'abort' })

    const card = buildResultCard(room.state())
    expect(card).toMatchObject({
      aborted: true,
      final: false,
      winner: null,
      winnerLabel: null,
      headline: 'Loạt đấu đã dừng',
      seriesScore: { blue: 1, red: 0 },
    })
    expect(card!.teams.blue.won).toBe(false)
    expect(card!.teams.red.won).toBe(false)
  })

  it('credits the opponent of a forfeited team even when that team was ahead', () => {
    const room = makeRoom({ bestOf: 3 })
    room.start()
    room.confirm('a')
    const state = room.state()
    const card = buildResultCard({ ...state, series: { ...state.series!, complete: true, forfeit_loser: 'a' } })
    expect(card).toMatchObject({
      winner: 'b',
      headline: 'Thắng do đối thủ bị xử thua',
      seriesScore: { blue: 1, red: 2 },
    })
  })

  it('returns null when no game has been confirmed and series is not complete', () => {
    const room = makeRoom({ bestOf: 3 })
    room.start()
    expect(buildResultCard(room.state())).toBeNull()
  })
})

describe('buildResultFileName', () => {
  it('builds ascii-safe filenames with Vietnamese diacritic folding', () => {
    expect(buildResultFileName('Phòng Đêm Thứ 6', 2)).toBe('customaov-phong-dem-thu-6-van-2.png')
    expect(buildResultFileName('Đấu Trường Đặc Biệt — 5v5!', 1)).toBe('customaov-dau-truong-dac-biet-5v5-van-1.png')
    expect(buildResultFileName('🔥🎮', 3)).toBe('customaov-phong-dau-van-3.png')
    expect(buildResultFileName('Kèo BO3', null)).toBe('customaov-keo-bo3-ket-qua.png')
  })
})

describe('fitText, initialsOf, and same-origin guard', () => {
  it('shrinks then ellipsizes 40-char Vietnamese names without breaking diacritics', () => {
    const { ctx } = makeMockContext()
    const longDecomposed = 'Nguyễn Hoàng Thiên Bảo Quân Thượng Đẳng'.normalize('NFD')

    const fitted = fitText(ctx, longDecomposed, {
      maxWidth: 220,
      maxSize: 24,
      minSize: 16,
      family: 'Inter',
    })
    expect(fitted.fontSize).toBe(16)
    expect(fitted.truncated).toBe(true)
    expect(fitted.text.endsWith('…')).toBe(true)
    // NFC composed: no orphan combining marks left behind.
    expect(/[\u0300-\u036f]/.test(fitted.text)).toBe(false)

    const short = fitText(ctx, 'Minh Anh', { maxWidth: 220, maxSize: 24, minSize: 16, family: 'Inter' })
    expect(short).toMatchObject({ text: 'Minh Anh', fontSize: 24, truncated: false })
  })

  it('extracts Vietnamese-safe initials for missing portraits', () => {
    expect(initialsOf('Triệu Vân')).toBe('TV')
    expect(initialsOf('Đạt')).toBe('ĐẠ')
    expect(initialsOf('Krixi')).toBe('KR')
  })

  it('only allows same-origin, data:image, or blob URLs to avoid tainting canvas', () => {
    expect(isSameOriginUrl('/asset/heroes/portraits/krixi.webp', 'http://localhost:5195')).toBe(true)
    expect(isSameOriginUrl('http://localhost:5195/a.png', 'http://localhost:5195')).toBe(true)
    expect(isSameOriginUrl('data:image/png;base64,AAA', 'http://localhost:5195')).toBe(true)
    expect(isSameOriginUrl('https://cdn.other.example/a.png', 'http://localhost:5195')).toBe(false)
    expect(isSameOriginUrl('//cdn.other.example/a.png', 'http://localhost:5195')).toBe(false)
  })
})

describe('drawResultCard & shareOrDownloadResultImage', () => {
  it('draws a 1080x1350 card with disclaimer and initials fallback when portraits are missing', () => {
    const room = makeRoom({ bestOf: 3, name: 'Phòng Đêm' })
    const g1 = room.start()
    room.act({ kind: 'assign', gameId: g1.id, mode: 'automatic' })
    room.confirm('a')
    const card = buildResultCard(room.state())!

    const { ctx, texts } = makeMockContext()
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ctx),
    } as unknown as HTMLCanvasElement

    drawResultCard(canvas, card, new Map())
    expect(canvas.width).toBe(RESULT_IMAGE_WIDTH)
    expect(canvas.height).toBe(RESULT_IMAGE_HEIGHT)
    expect(texts).toContain(RESULT_DISCLAIMER)
    expect(texts).toContain('CHIẾN THẮNG VÁN 1')
    expect(texts).toContain('Phòng Đêm')
  })

  it('on touch devices uses navigator.share when navigator.canShare({files}) returns true, silences AbortError, and downloads on other share failures', async () => {
    const room = makeRoom({ bestOf: null, name: 'Phòng Chia Sẻ' })
    room.start()
    room.confirm('a')

    const { ctx } = makeMockContext()
    let downloadedName = ''
    const clickSpy = vi.fn()
    const realCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => ctx,
          toBlob: (cb: BlobCallback) => cb(new Blob(['png'], { type: 'image/png' })),
        } as unknown as HTMLCanvasElement
      }
      if (tag === 'a') {
        const a = realCreateElement('a')
        a.click = () => {
          downloadedName = a.download
          clickSpy()
        }
        return a
      }
      return realCreateElement(tag)
    }) as typeof document.createElement)

    const origCreateUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
    const origRevokeUrl = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:mock-png'), configurable: true, writable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true })

    const canShare = vi.fn(() => true)
    const share = vi.fn().mockResolvedValueOnce(undefined)
    Object.defineProperty(navigator, 'canShare', { value: canShare, configurable: true })
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    let touch = false
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: touch && query === '(pointer: coarse)' }))

    try {
      expect(await shareOrDownloadResultImage(room.state())).toBe('downloaded')
      expect(share).not.toHaveBeenCalled()
      expect(clickSpy).toHaveBeenCalledTimes(1)
      clickSpy.mockClear()
      touch = true

      expect(await shareOrDownloadResultImage(room.state())).toBe('shared')
      expect(canShare).toHaveBeenCalledTimes(1)
      const sharedArg = share.mock.calls[0][0] as { files: File[] }
      expect(sharedArg.files[0].name).toBe('customaov-phong-chia-se-van-1.png')
      expect(sharedArg.files[0].type).toBe('image/png')
      expect(clickSpy).not.toHaveBeenCalled()

      const abortErr = new DOMException('Cancelled', 'AbortError')
      share.mockRejectedValueOnce(abortErr)
      expect(await shareOrDownloadResultImage(room.state())).toBe('cancelled')
      expect(clickSpy).not.toHaveBeenCalled()

      share.mockRejectedValueOnce(new Error('Share failed'))
      expect(await shareOrDownloadResultImage(room.state())).toBe('downloaded')
      expect(clickSpy).toHaveBeenCalledTimes(1)
      expect(downloadedName).toBe('customaov-phong-chia-se-van-1.png')
    } finally {
      vi.unstubAllGlobals()
      if (origCreateUrl) Object.defineProperty(URL, 'createObjectURL', origCreateUrl)
      else Reflect.deleteProperty(URL, 'createObjectURL')
      if (origRevokeUrl) Object.defineProperty(URL, 'revokeObjectURL', origRevokeUrl)
      else Reflect.deleteProperty(URL, 'revokeObjectURL')
    }
  })

  it('falls back to downloading the PNG when navigator.canShare is unavailable or false', async () => {
    const room = makeRoom({ bestOf: null, name: 'Phòng Tải Về' })
    room.start()
    room.confirm('b')

    const { ctx } = makeMockContext()
    let downloadedName = ''
    const clickSpy = vi.fn()
    const realCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => ctx,
          toBlob: (cb: BlobCallback) => cb(new Blob(['png'], { type: 'image/png' })),
        } as unknown as HTMLCanvasElement
      }
      if (tag === 'a') {
        const a = realCreateElement('a')
        a.click = () => {
          downloadedName = a.download
          clickSpy()
        }
        return a
      }
      return realCreateElement(tag)
    }) as typeof document.createElement)

    const origCreateUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
    const origRevokeUrl = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')
    const createUrl = vi.fn(() => 'blob:mock-png')
    const revokeUrl = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { value: createUrl, configurable: true, writable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeUrl, configurable: true, writable: true })
    Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true })
    Object.defineProperty(navigator, 'share', { value: vi.fn(), configurable: true })

    try {
      expect(await shareOrDownloadResultImage(room.state())).toBe('downloaded')
      expect(createUrl).toHaveBeenCalledTimes(1)
      expect(clickSpy).toHaveBeenCalledTimes(1)
      expect(downloadedName).toBe('customaov-phong-tai-ve-van-1.png')
    } finally {
      if (origCreateUrl) Object.defineProperty(URL, 'createObjectURL', origCreateUrl)
      else Reflect.deleteProperty(URL, 'createObjectURL')
      if (origRevokeUrl) Object.defineProperty(URL, 'revokeObjectURL', origRevokeUrl)
      else Reflect.deleteProperty(URL, 'revokeObjectURL')
    }
  })
})
