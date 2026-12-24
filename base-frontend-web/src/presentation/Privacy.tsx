import { useState } from 'react'

export function useStreamer() {
  const [privateMode, set] = useState(() => {
    try { return sessionStorage.getItem('customaov.streamer') !== 'off' } catch { return true }
  })
  return [privateMode, <button type="button" aria-pressed={privateMode}
    className="rounded-btn border border-line-strong px-3 py-2 text-sm"
    title="Chỉ che thông tin trong phòng. Thanh địa chỉ và thông báo ngoài web vẫn có thể lộ."
    onClick={()=>{
      try { sessionStorage.setItem('customaov.streamer',privateMode?'off':'on') } catch { /* session only */ }
      set(!privateMode)
    }}>Streamer · {privateMode?'Bật':'Tắt'}</button>] as const
}
