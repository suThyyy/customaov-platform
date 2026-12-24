import waitTeamsArt from '../../../../asset/skins/01-Dau-an-Viet/04-Veres-Men-Lam-Hon-Gom.jpg'
import lineupArt from '../../../../asset/skins/01-Dau-an-Viet/05-Bright-Ky-Lan-Soai.jpg'
import iceArt from '../../../../asset/skins/02-Than-long/11-Trieu-Van-Minh-Chung-Long-De.jpg'
import waitNeutralArt from '../../../../asset/skins/02-Than-long/12-Airi-Bich-Hai-Thanh-Nu.jpg'
import fireArt from '../../../../asset/skins/02-Than-long/16-Florentino-Hoa-Diem-Than-Long.jpg'
import draftArt from '../../../../asset/skins/02-Than-long/17-Violet-Than-Long-Ty-Ty.jpg'
import blueCrest from '../../../../asset/badges/bg0.jpg'
import redCrest from '../../../../asset/badges/bg2.jpg'
import type { DisplaySide } from '../contract'

export interface SceneArtAsset {
  readonly src: string
  readonly focus: string
}

export const SCENE_ART = {
  waitTeams: { src: waitTeamsArt, focus: '50% 0%' },
  waitNeutral: { src: waitNeutralArt, focus: '70% 24%' },
  lineup: { src: lineupArt, focus: '50% 30%' },
  ice: { src: iceArt, focus: '50% 30%' },
  fire: { src: fireArt, focus: '40% 30%' },
  champion: { src: fireArt, focus: '50% 40%' },
  draft: { src: draftArt, focus: '50% 20%' },
} as const satisfies Record<string, SceneArtAsset>

export const TEAM_CREST: Record<DisplaySide, string> = {
  blue: blueCrest,
  red: redCrest,
}
