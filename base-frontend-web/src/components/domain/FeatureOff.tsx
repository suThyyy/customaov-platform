import type { ReactNode } from 'react'
import type { Feature } from '../../platform/config'
import { useAppConfig } from '../../platform/store'
import { PageHeader } from '../layout/PageHeader'
import { ButtonLink } from '../ui/Button'
import type { ArtPlacement } from './ArtBackdrop'

type Props = { title: string; art: ArtPlacement; back: [to: string, label: string] }

export function FeatureOff({ title, art, back: [to, label] }: Props) {
  return (
    <div className="min-w-0 space-y-6 pb-8">
      <PageHeader art={art} variant="discover" title={title} description="Tính năng này đang tạm tắt. Những gì đang diễn ra vẫn dùng bình thường."
        actions={<ButtonLink to={to} variant="outline">{label}</ButtonLink>} />
    </div>
  )
}

/** Hides a page while its switch is off. The server refuses the same action on its own. */
export function FeatureGate({ feature, children, ...page }: Props & { feature: Feature; children: ReactNode }) {
  return useAppConfig().settings[feature] ? children : <FeatureOff {...page} />
}
