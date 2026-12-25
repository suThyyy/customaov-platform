import { normalizeHeroKey } from '../../broadcast/v2/lineup/heroSearch'

/**
 * Vị trí ngang của khuôn mặt trong tranh (0 là mép trái, 1 là mép phải).
 * heroArt căn cho khung rộng nên ở dải hẹp các tướng này bị cắt mất mặt; tướng không có ở đây thì dùng heroArt.
 */
const FACE_X: Readonly<Record<string, number>> = {
  airi: .35, alice: .665, annette: .575, aoi: .455, arduin: .42, bonnie: .61, bright: .57, butterfly: .475,
  capheny: .56, celica: .44, charlotte: .44, chaugnar: .61, dextra: .64, dieuthuyen: .56, dyadia: .55, elandorr: .455,
  erin: .53, errol: .44, florentino: .48, gildur: .43, hayate: .515, ignis: .53, ilumia: .245, jinna: .42,
  kahlii: .445, kilgroth: .62, kriknak: .41, krixi: .545, krizzix: .55, lauriel: .57, laville: .5, lorion: .53,
  lumburr: .55, maloch: .38, mganga: .535, murad: .53, nakroth: .445, ngokhong: .44, omega: .58, omen: .61,
  paine: .57, preyta: .38, qi: .54, rourke: .57, roxie: .43, slimz: .43, tamyn: .66, teemee: .57,
  theflash: .68, thorne: .39, tulen: .485, veres: .495, wiro: .25, yena: .43, zata: .545, zill: .39,
  zip: .5, zuka: .6,
}
/** Gần như mọi tranh tướng đều 1.63; vài tranh rộng hơn chỉ lệch nhẹ. */
const ART_RATIO = 1.63

/** object-position ngang đưa khuôn mặt tới `center` (px từ mép trái ô); undefined khi chưa có số đo hoặc tranh không bị cắt ngang. */
export function faceFocus(hero: string | null, width: number, height: number, center: number): string | undefined {
  const face = hero ? FACE_X[normalizeHeroKey(hero)] : undefined
  const spare = height * ART_RATIO - width
  if (face === undefined || spare <= 0) return undefined
  const percent = (face * height * ART_RATIO - center) / spare * 100
  return `${Math.round(Math.min(100, Math.max(0, percent)))}%`
}
