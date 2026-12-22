import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import art from '../../lib/thienQuangArt.json'
import { ArtBackdrop, type ArtPlacement } from './ArtBackdrop'

afterEach(cleanup)

it.each(Object.keys(art) as ArtPlacement[])('loads the configured artwork for %s', placement => {
  const { container } = render(<ArtBackdrop placement={placement} />)
  const src = container.querySelector('img')?.getAttribute('src')
  expect(src, String(art[placement][0])).toBeTruthy()
})
