import { useEffect, useState, type ReactNode } from 'react'
import { localRoomModesEnabled, roomModesEnabled } from '../../../api/roomModes'
import { RoomModesConsole } from './RoomModesConsole'

export function RoomModesGate({roomId,children}:{roomId:string;children:ReactNode}) {
  const [enabled,setEnabled]=useState<boolean|null>(()=>localRoomModesEnabled(roomId)),[error,setError]=useState('')
  useEffect(()=>{let active=true;roomModesEnabled(roomId).then(v=>{if(active)setEnabled(v)},e=>{if(active)setError(e instanceof Error?e.message:'Không tải được hợp đồng phòng.')});return()=>{active=false}},[roomId])
  if(error)return <p role="alert">{error}</p>
  if(enabled===null)return <p role="status">Đang tải phòng…</p>
  return enabled?<RoomModesConsole key={roomId} roomId={roomId}/>:children
}
