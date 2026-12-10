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
it('validates the name and creates an OPEN room with defaults and the Host as first player',async()=>{
  const user=userEvent.setup();setup()
  await user.click(await screen.findByText('Tạo phòng',{selector:'button'}));expect(screen.getByRole('alert').textContent).toContain('3 đến 60')
  await user.type(screen.getByLabelText('Tên phòng'),'Phòng Thường QA')
  await user.click(screen.getByRole('radio',{name:/Công khai/}))
  await user.click(screen.getByText('Tạo phòng',{selector:'button'}))
  const state=await readRoomV2((await screen.findByTestId('room-id')).textContent!)
  expect(state.room).toMatchObject({room_mode:'NORMAL',best_of:null,phase_v2:'OPEN',visibility:'public',play_style:'fun'})
  expect(state.members).toHaveLength(1)
})
