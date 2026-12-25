import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import art from '../../lib/thienQuangArt.json'
import { SKIN_VIDEOS, SKIN_VIDEOS_SMALL, SKINS } from '../../platform/skins'
import { ArtBackdrop, type ArtPlacement } from './ArtBackdrop'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it.each(Object.keys(art) as ArtPlacement[])('loads the configured artwork for %s', placement => {
  const { container } = render(<ArtBackdrop placement={placement} />)
  const src = container.querySelector('img')?.getAttribute('src')
  expect(src, String(art[placement][0])).toBeTruthy()
})

it('pairs every clip with a still', () => {
  expect(Object.keys(SKIN_VIDEOS)).toHaveLength(15)
  for (const path of Object.keys(SKIN_VIDEOS)) expect(SKINS[path], path).toBeTruthy()
})

it('has a 720p copy of every clip and uses it only on small screens', () => {
  expect(Object.keys(SKIN_VIDEOS_SMALL)).toEqual(Object.keys(SKIN_VIDEOS))
  const src = () => render(<ArtBackdrop placement="landing" priority />).container.querySelector('video')!.getAttribute('src')
  const path = String(art.landing[0])
  expect(src()).toBe(SKIN_VIDEOS[path])
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width') }))
  expect(src()).toBe(SKIN_VIDEOS_SMALL[path])
})

it('swaps the still for the video only once it plays, and back when it fails', () => {
  const { container } = render(<ArtBackdrop placement="landing" priority />)
  const still = container.querySelector('img')!, video = container.querySelector('video')!
  expect(video.muted).toBe(true)
  expect(still.dataset.motion).toBeUndefined()
  fireEvent.playing(video)
  expect(still.dataset.motion).toBe('playing')
  fireEvent.error(video)
  expect(container.querySelector('video')).toBeNull()
  expect(container.querySelector('img')?.dataset.motion).toBeUndefined()
})

it('does not load video in cards, with reduced motion or with data saver', () => {
  expect(render(<ArtBackdrop placement="landing" />).container.querySelector('video')).toBeNull()
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  expect(render(<ArtBackdrop placement="landing" priority />).container.querySelector('video')).toBeNull()
  vi.unstubAllGlobals()
  vi.stubGlobal('navigator', { connection: { saveData: true } })
  expect(render(<ArtBackdrop placement="landing" priority />).container.querySelector('video')).toBeNull()
})
