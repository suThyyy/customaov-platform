import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import art from '../../lib/thienQuangArt.json'
import { SKIN_VIDEOS, SKINS } from '../../platform/skins'
import { ArtBackdrop, type ArtPlacement } from './ArtBackdrop'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it.each(Object.keys(art) as ArtPlacement[])('loads the configured artwork for %s', placement => {
  const { container } = render(<ArtBackdrop placement={placement} />)
  const src = container.querySelector('img')?.getAttribute('src')
  expect(src, String(art[placement][0])).toBeTruthy()
})

it('pairs every clip with a still', () => {
  expect(Object.keys(SKIN_VIDEOS)).toHaveLength(14)
  for (const path of Object.keys(SKIN_VIDEOS)) expect(SKINS[path], path).toBeTruthy()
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
