import type { Presentation } from '../contract'
import { getHeroPortrait, getHeroSplash } from '../lineup/heroArt'
import { SCENE_ART, TEAM_CREST } from './assets'

export interface HeroStageArt {
  src: string
  position: string
}

// Tạm bọc getHeroSplash; khi nhánh lineup thêm getHeroStage vào heroArt.ts, PM sẽ nối lại tại đây.
export function getHeroStage(name: string | null | undefined): HeroStageArt | null {
  const src = getHeroSplash(name)
  if (!src) return null
  return { src, position: '50% 30%' }
}

export type ResolvedHeroVisual =
  | { kind: 'stage'; src: string; position: string }
  | { kind: 'portrait'; src: string }
  | { kind: 'name'; label: string }

export function resolveHeroVisual(name: string | null | undefined): ResolvedHeroVisual {
  const stage = getHeroStage(name)
  if (stage) return { kind: 'stage', src: stage.src, position: stage.position }
  const portrait = getHeroPortrait(name)
  if (portrait) return { kind: 'portrait', src: portrait }
  return { kind: 'name', label: name?.trim() || 'Chưa chọn' }
}

export function collectSceneImageUrls(presentation: Presentation): string[] {
  const urls = new Set<string>()
  const { scene, payload } = presentation

  if (payload.blue.logoKey) urls.add(TEAM_CREST.blue)
  if (payload.red.logoKey) urls.add(TEAM_CREST.red)

  if (scene === 'WAITING') {
    if (payload.mode === 'neutral') {
      urls.add(SCENE_ART.waitNeutral.src)
    } else {
      urls.add(SCENE_ART.waitTeams.src)
      urls.add(SCENE_ART.ice.src)
      urls.add(SCENE_ART.fire.src)
    }
  } else if (scene === 'DRAFT_FRAME') {
    if (payload.layoutProfile === 'safe-16x9') {
      urls.add(SCENE_ART.ice.src)
      urls.add(SCENE_ART.fire.src)
    } else if (payload.layoutProfile === 'cutout-16x9') {
      urls.add(SCENE_ART.ice.src)
      urls.add(SCENE_ART.fire.src)
      urls.add(SCENE_ART.gate.src)
    }
  } else if (scene === 'RESULT_FRAME') {
    if (payload.layoutProfile === 'safe-16x9') {
      urls.add(SCENE_ART.ice.src)
      urls.add(SCENE_ART.fire.src)
    }
    if (payload.result.status === 'series_won') {
      urls.add(SCENE_ART.champion.src)
    }
  } else if (scene === 'LINEUP') {
    urls.add(SCENE_ART.lineup.src)
    for (const slot of payload.slots) {
      const stage = getHeroStage(slot.hero)
      if (stage) {
        urls.add(stage.src)
      } else {
        const portrait = getHeroPortrait(slot.hero)
        if (portrait) urls.add(portrait)
      }
    }
  }

  return [...urls]
}
