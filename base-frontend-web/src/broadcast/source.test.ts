import { expect,it } from 'vitest'
import { control,readSignal } from '../api/broadcast'
it('projects a safe snapshot, separates preview and program, and invalidates links',async()=>{
  const side={name:'Đỏ',players:[{name:'An',hero:'Violet',lane:'adc',account_id:'secret'}]}
  const input={title:'Tối',room:'secret',code:'secret',a:side,b:side,blue:1,red:0,game:2,bo:3,playing:true}
  const preview=await control(input,'live','preview')
  expect(preview.link).toBeNull()
  expect(preview.preview?.players[0]).toEqual({name:'An',side:'a',hero:'Violet',lane:'adc'})
  const signal=await control(input,'live','publish',preview)
  const next=await control(input,'break','preview')
  expect(next.preview?.players).toEqual([])
  await expect(control(input,'live','publish',preview)).rejects.toThrow()
  expect((await readSignal(signal.link!))?.scene).toBe('live')
  expect(JSON.stringify(await readSignal(signal.link!))).not.toContain('secret')
  await expect(control(input,'break','publish',preview)).rejects.toThrow()
  const changed=await control(input,'break','rotate',next)
  expect(await readSignal(signal.link!)).toBeNull()
  const live=await control(input,'live','publish',await control(input,'live','preview',changed))
  await control(input,'live','revoke',live)
  expect(await readSignal(live.link!)).toBeNull()
})
