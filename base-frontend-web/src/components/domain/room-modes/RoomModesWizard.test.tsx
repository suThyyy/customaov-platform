import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { AppProviders } from '../../../context/AppContext'
import CreateRoom from '../../../pages/CreateRoom'
import { readRoomV2 } from '../../../api/roomModes'
afterEach(cleanup)
beforeEach(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('customaov.mockLoggedIn','1');sessionStorage.setItem('customaov.mockRole','admin')})
function Probe(){return <p data-testid="room-id">{useParams().id}</p>}
function setup(){return render(<AppProviders><MemoryRouter initialEntries={['/rooms/new']}><Routes><Route path="/rooms/new" element={<CreateRoom/>}/><Route path="/rooms/:id" element={<Probe/>}/></Routes></MemoryRouter></AppProviders>)}
it('defaults NORMAL, validates name, creates persisted room through four steps',async()=>{
  const user=userEvent.setup();setup()
  expect((await screen.findByLabelText('Chế độ phòng') as HTMLSelectElement).value).toBe('NORMAL')
  expect(screen.queryByLabelText('Thể thức')).toBeNull()
  await user.click(screen.getByText('Tiếp tục'));expect(screen.getByRole('alert').textContent).toContain('3 đến 60')
  await user.type(screen.getByLabelText('Tên phòng'),'Phòng Thường QA')
  for(let i=0;i<3;i++)await user.click(screen.getByText('Tiếp tục'))
  await user.click(screen.getByText('Tạo phòng'))
  const id=(await screen.findByTestId('room-id')).textContent!
  expect((await readRoomV2(id)).room).toMatchObject({room_mode:'NORMAL',best_of:null,phase_v2:'OPEN'})
})
it.each([1,3,5,7])('supports competitive BO%i and back navigation',async n=>{
  const user=userEvent.setup();setup()
  await user.type(await screen.findByLabelText('Tên phòng'),'Phòng Thi đấu QA')
  await user.selectOptions(screen.getByLabelText('Chế độ phòng'),'COMPETITIVE')
  await user.selectOptions(screen.getByLabelText('Thể thức'),String(n))
  await user.click(screen.getByText('Tiếp tục'));await user.click(screen.getByText('Quay lại'))
  expect((screen.getByLabelText('Thể thức') as HTMLSelectElement).value).toBe(String(n))
  for(let i=0;i<3;i++)await user.click(screen.getByText('Tiếp tục'))
  await user.click(screen.getByText('Tạo phòng'))
  expect((await readRoomV2((await screen.findByTestId('room-id')).textContent!)).room.best_of).toBe(n)
})
