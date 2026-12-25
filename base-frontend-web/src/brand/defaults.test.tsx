import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Avatar } from '../components/ui/primitives'
import { Crest } from '../competition/Shared'
import { AVATAR_CODE_PATTERN, UpdateMeBodySchema } from '@customaov/contracts'
import { avatarAt, BRAND_AVATARS, defaultAvatar, defaultCup, resolveAvatar, roomAvatars } from './defaults'
import { crestLetters, hashOf, layoutLetters } from './monogram'

afterEach(cleanup)
const src = (root: HTMLElement) => root.querySelector('img')?.getAttribute('src')
const ids = Array.from({ length: 200 }, (_, i) => 'id-' + i)

it('keeps one image per id and can reach the whole set', () => {
  expect(defaultAvatar('u1')).toBe(defaultAvatar('u1'))
  expect(new Set(Array.from({ length: 1200 }, (_, i) => defaultAvatar('id-' + i))).size).toBe(BRAND_AVATARS.length)
  expect(new Set(ids.map(defaultCup)).size).toBe(6)
  expect(new Set(Array.from({ length: 10 }, (_, i) => avatarAt(i))).size).toBe(10)
})

it('stores a pickable avatar as a code and turns it back into an image', () => {
  expect(BRAND_AVATARS.filter((item) => item.kind === 'chibi')).toHaveLength(40)
  expect(BRAND_AVATARS.filter((item) => item.kind === 'pixel')).toHaveLength(40)
  for (const { code, name, url } of BRAND_AVATARS) {
    expect(code).toMatch(AVATAR_CODE_PATTERN)
    expect(name).toBeTruthy()
    expect(name).not.toContain('tuong-')
    expect(resolveAvatar(code)).toBe(url)
  }
  expect(resolveAvatar('avatar:da-xoa')).toBeUndefined()
  expect(resolveAvatar('')).toBeUndefined()
  expect(resolveAvatar('https://example.com/a.png')).toBe('https://example.com/a.png')
  expect(UpdateMeBodySchema.safeParse({ avatarUrl: 'avatar:tuong-murad' }).success).toBe(true)
  expect(UpdateMeBodySchema.safeParse({ avatarUrl: 'https://example.com/a.png' }).success).toBe(false)
  expect(UpdateMeBodySchema.safeParse({ avatarUrl: 'avatar:../x' }).success).toBe(false)
})

it('spreads ids that differ only at the end', () => {
  const counts = new Map<string, number>()
  for (let i = 0; i < 1200; i++) { const url = defaultAvatar('guest-000' + i); counts.set(url, (counts.get(url) ?? 0) + 1) }
  expect(Math.max(...counts.values())).toBeLessThan(60)
  expect(new Set(Array.from({ length: 1200 }, (_, i) => 'team-' + i).map((id) => hashOf(id) % 4 + '/' + (hashOf(id) >>> 4) % 10)).size).toBe(40)
})

it('gives guests in a room different faces and leaves accounts alone', () => {
  const members = [...Array.from({ length: 9 }, (_, i) => ({ id: 'g' + i, user_id: null })), { id: 'm1', user_id: 'u1' }]
  const room = roomAvatars(members)
  expect(new Set(room.values()).size).toBe(10)
  expect(room.get('m1')).toBe(defaultAvatar('u1'))
  expect(roomAvatars(members.concat({ id: 'late', user_id: null })).get('g0')).toBe(room.get('g0'))
  expect(roomAvatars(Array.from({ length: 90 }, (_, i) => ({ id: 'g' + i }))).size).toBe(90)
})

it('turns any team name into letters it can draw', () => {
  expect(['Hỏa Phượng', 'GAM', 'Đại Bàng', 'Wolf', 'Rồng Lửa Miền Tây', 'Team 5', '★★', ''].map(crestLetters))
    .toEqual(['HP', 'GAM', 'DB', 'W', 'RLM', 'T5', 'V', 'V'])
  expect(layoutLetters('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789').parts).toHaveLength(36)
})

it('prefers the uploaded avatar, then the default, then initials', () => {
  const { container } = render(<Avatar src="https://example.com/a.png" seed="u1" name="An Bình" alt="" />)
  expect(src(container)).toBe('https://example.com/a.png')
  fireEvent.error(container.querySelector('img')!)
  expect(src(container)).toBe(defaultAvatar('u1'))
  fireEvent.error(container.querySelector('img')!)
  expect(container.textContent).toBe('AB')
})

it('gives crests only to real teams', () => {
  const empty = render(<Crest name="Thắng trận 1" team={undefined} />)
  expect(empty.container.querySelector('svg')).toBeNull()
  const team = render(<Crest name="Rồng Lửa" url="https://example.com/x.png" team="t1" />)
  fireEvent.error(team.container.querySelector('img')!)
  expect(team.container.querySelectorAll('svg path').length).toBeGreaterThan(4)
})
