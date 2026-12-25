import { cleanup, render, waitFor } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, expect, it, vi } from 'vitest'
import { resolveAvatar } from '../brand/defaults'
import { Avatar } from '../components/ui/primitives'
import { setAccountAvatar } from './avatars'
import { setSupabaseClientForUnitTests } from './supabase/client'

vi.mock('./source', () => ({ DATA_SOURCE: 'supabase' }))
afterEach(() => { cleanup(); vi.unstubAllEnvs(); setSupabaseClientForUnitTests(null) })

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const shown = () => [...document.querySelectorAll('img')].map((image) => image.getAttribute('src'))

it('asks once for everyone on the page and shows what they chose', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://du-an.supabase.co/')
  const upload = `${id(2)}/${id(9)}.jpg`
  const rpc = vi.fn().mockResolvedValue({ data: { [id(1)]: 'avatar:tuong-murad', [id(2)]: 'upload:' + upload }, error: null })
  setSupabaseClientForUnitTests({ rpc } as unknown as SupabaseClient)
  render(<>{[id(1), id(2), id(3), 'khach-1'].map((seed) => <Avatar key={seed} seed={seed} alt="" />)}<Avatar src="/rieng.png" seed={id(4)} alt="" /></>)
  const murad = resolveAvatar('avatar:tuong-murad')
  await waitFor(() => expect(shown().slice(0, 2)).toEqual([murad, 'https://du-an.supabase.co/storage/v1/object/public/avatars/' + upload]))
  expect(rpc).toHaveBeenCalledTimes(1)
  expect(rpc).toHaveBeenCalledWith('read_avatars', { p_users: [id(1), id(2), id(3)] })
  expect(shown()[2]).toMatch(/(chi|tuong)-/)

  setAccountAvatar(id(3), murad)
  await waitFor(() => expect(shown()[2]).toBe(murad))
})

it('keeps the default picture when the server cannot answer', async () => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'function not found' } })
  setSupabaseClientForUnitTests({ rpc } as unknown as SupabaseClient)
  render(<Avatar seed={id(5)} alt="" />)
  await waitFor(() => expect(rpc).toHaveBeenCalled())
  expect(shown()[0]).toMatch(/(chi|tuong)-/)
})
