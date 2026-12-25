import { useEffect, useRef, useState } from 'react'
import { Share2 } from 'lucide-react'
import type { RoomV2State } from '../../../api/roomModesTypes'
import { useToast } from '../../../context/AppContext'
import { Button } from '../../ui/Button'

export function ShareImageButton({ state, className }: { state: RoomV2State; className?: string }) {
  const { notify } = useToast()
  const [sharing, setSharing] = useState(false)
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  const share = async () => {
    if (sharing) return
    setSharing(true)
    try {
      const { shareOrDownloadResultImage } = await import('./resultImage')
      await shareOrDownloadResultImage(state)
    } catch (error) {
      const abortedByUser = typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'
      if (!abortedByUser) notify('Không tạo được ảnh kết quả. Hãy thử lại.')
    } finally {
      if (mountedRef.current) setSharing(false)
    }
  }

  return (
    <Button
      variant="outline"
      className={className}
      disabled={sharing}
      aria-busy={sharing || undefined}
      leftIcon={<Share2 size={16} aria-hidden />}
      onClick={() => void share()}
    >
      {sharing ? 'Đang tạo ảnh…' : 'Chia sẻ ảnh'}
    </Button>
  )
}
