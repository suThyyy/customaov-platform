import { useState } from 'react'
import { ImageUp } from 'lucide-react'
import { BRAND_AVATARS, type BrandAvatar } from '../../brand/defaults'
import { cn } from '../../lib/cn'
import { RadioGroup } from '../ui/RadioGroup'

type Kind = BrandAvatar['kind'] | 'upload'
const KINDS: { value: Kind; label: string }[] = [
  { value: 'pixel', label: 'Tướng pixel' }, { value: 'chibi', label: 'Chibi' }, { value: 'upload', label: 'Ảnh của bạn' },
]

/** `url` là ảnh đang chọn, dùng để đánh dấu trong lưới. */
export function AvatarPicker({ url, onPick, onFile, error }: {
  url?: string; onPick: (avatar: BrandAvatar) => void; onFile: (file: File) => void; error?: string
}) {
  const [kind, setKind] = useState<Kind>(() => BRAND_AVATARS.find((item) => item.url === url)?.kind ?? 'pixel')
  return (
    <div className="grid gap-3">
      <RadioGroup variant="segmented" ariaLabel="Loại ảnh đại diện" value={kind} onChange={setKind} options={KINDS} />
      {kind === 'upload' ? (
        <div className="grid gap-2">
          <label className="relative flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-btn border border-dashed border-line-strong bg-surface-2 px-3 py-4 text-sm font-semibold transition-colors hover:border-gold/70 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold">
            <ImageUp size={18} aria-hidden />
            Chọn ảnh từ máy
            <input type="file" accept="image/*" className="sr-only" aria-describedby="avatar-upload-hint"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = '' // chọn lại đúng file cũ vẫn nhận
                if (file) onFile(file)
              }} />
          </label>
          <p id="avatar-upload-hint" className="text-sm text-fg-muted">Ảnh được cắt vuông ở giữa. Mọi người đều có thể thấy ảnh này.</p>
        </div>
      ) : (
        <fieldset className="max-h-56 overflow-y-auto rounded-btn border border-line bg-surface-2 p-2">
          <legend className="sr-only">Chọn ảnh đại diện</legend>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-7">
            {BRAND_AVATARS.filter((item) => item.kind === kind).map((item) => (
              <label key={item.code} title={item.name} className="relative cursor-pointer">
                <input type="radio" name="avatar" className="peer sr-only" checked={url === item.url} onChange={() => onPick(item)} />
                <img src={item.url} alt={item.name} loading="lazy" className={cn(
                  'aspect-square w-full rounded-full border-2 border-transparent object-cover transition-colors hover:border-white/40',
                  'peer-checked:border-gold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold',
                )} />
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  )
}
