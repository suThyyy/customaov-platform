import { useState } from 'react'
import { BRAND_AVATARS, type BrandAvatar } from '../../brand/defaults'
import { cn } from '../../lib/cn'
import { RadioGroup } from '../ui/RadioGroup'

type Kind = BrandAvatar['kind'] | 'link'
const KINDS: { value: Kind; label: string }[] = [
  { value: 'pixel', label: 'Tướng pixel' }, { value: 'chibi', label: 'Chibi' }, { value: 'link', label: 'Link ảnh' },
]
const kindOf = (value: string): Kind => BRAND_AVATARS.find((item) => item.code === value)?.kind ?? (value ? 'link' : 'pixel')

/** `value` là mã ảnh có sẵn, link https hoặc chuỗi rỗng khi dùng ảnh mặc định. */
export function AvatarPicker({ value, onChange, error }: { value: string; onChange: (value: string) => void; error?: string }) {
  const [kind, setKind] = useState<Kind>(() => kindOf(value))
  return (
    <div className="grid gap-3">
      <RadioGroup variant="segmented" ariaLabel="Loại ảnh đại diện" value={kind} onChange={setKind} options={KINDS} />
      {kind === 'link' ? (
        <input
          aria-label="Link ảnh đại diện"
          type="url"
          inputMode="url"
          placeholder="https://example.com/avatar.jpg"
          value={value.startsWith('avatar:') ? '' : value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'edit-profile-avatarUrl-error' : undefined}
          className="w-full rounded-btn border border-line-strong bg-surface-2 px-3 py-2 text-base text-fg outline-none transition-colors placeholder:text-fg-subtle focus:border-gold/70 focus:ring-2 focus:ring-gold/15 aria-invalid:border-danger"
        />
      ) : (
        <fieldset className="max-h-56 overflow-y-auto rounded-btn border border-line bg-surface-2 p-2">
          <legend className="sr-only">Chọn ảnh đại diện</legend>
          <div className="grid grid-cols-5 gap-2 sm:grid-cols-7">
            {BRAND_AVATARS.filter((item) => item.kind === kind).map((item) => (
              <label key={item.code} title={item.name} className="relative cursor-pointer">
                <input type="radio" name="avatar" className="peer sr-only" checked={value === item.code} onChange={() => onChange(item.code)} />
                <img src={item.url} alt={item.name} loading="lazy" className={cn(
                  'aspect-square w-full rounded-full border-2 border-transparent object-cover transition-colors hover:border-white/40',
                  'peer-checked:border-gold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold',
                )} />
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {error && <span id="edit-profile-avatarUrl-error" className="text-sm text-danger">{error}</span>}
    </div>
  )
}
