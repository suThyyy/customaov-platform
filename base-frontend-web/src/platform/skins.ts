import art from '../lib/thienQuangArt.json'

const files = import.meta.glob<string>('../../asset/skins/**/*.{jpg,jpeg,webp,avif}', { eager: true, query: '?url', import: 'default' })
/** "01-Dau-an-Viet/01-Lauriel-Lac-Than.jpg" → bundled URL. */
export const SKINS: Record<string, string> = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.replace('../../asset/skins/', ''), url]))

const clips = import.meta.glob<string>('../../asset/skins/**/*.mp4', { eager: true, query: '?url', import: 'default' })
/** Picture path → its animated version. The picture is the first frame of the clip. */
export const SKIN_VIDEOS: Record<string, string> = Object.fromEntries(Object.entries(clips).map(([path, url]) => [path.replace('../../asset/skins/', '').replace(/\.mp4$/, '.webp'), url]))

const smallClips = import.meta.glob<string>('../../asset/skins-mobile/*.mp4', { eager: true, query: '?url', import: 'default' })
/** The same clips at 720p for phones. */
export const SKIN_VIDEOS_SMALL: Record<string, string> = Object.fromEntries(Object.keys(SKIN_VIDEOS).flatMap(path => {
  const url = smallClips['../../asset/skins-mobile/' + path.split('/').pop()!.replace(/\.webp$/, '.mp4')]
  return url ? [[path, url]] : []
}))

const NAMES: Record<string, string> = {
  '01': 'Lauriel Lạc thần', '02': 'Volkath Xung thiên thần tướng', '03': 'Ilumia Thiên nữ áo dài', '04': 'Veres Men Lam Hồn Gốm', '05': 'Bright Kỳ Lân Soái', '06': 'Laville Kim quy thần vương',
  '07': 'Natalya Mị muốn đi chơi', '08': 'Grakk Màu cờ sắc áo', '09': 'Natalya Nghệ nhân lân', '10': 'Nakroth Lôi Quang Sứ', '11': 'Triệu Vân Minh Chung Long Đế', '12': 'Airi Bích hải thánh nữ',
  '13': 'Tulen Hoả thần long tộc', '14': 'Yena Trấn Yêu Thần Lộc', '15': "Tel'Annas Thiên Vũ Thần Long", '16': 'Florentino Hỏa diệm Thần Long', '17': 'Violet Thần long tỷ tỷ', '18': 'Liliana Lưu Thủy Thần Long',
  '19': 'Murad Chí tôn thần kiếm', '20': 'Butterfly Ninh Tần', '21': 'Ilumia Lưỡng Nghi Long Hậu', '22': 'Aoi Lam Hải quận chúa', '23': 'Tulen Chí tôn kiếm tiên', '24': 'Krixi Uyên Ương Mộng Điệp',
  '25': 'Zata Chí tôn Tà Phượng', '26': 'Violet Vọng nguyệt Long Cơ', '27': 'Murad Thiên Luân Kiếm Thánh', '28': 'Nakroth Quán quân', '29': 'Florentino Quán quân', '30': 'Allain Lân sư Vũ thần',
  '31': 'Alice bé du xuân', '32': 'Yan Nghệ nhân trung thu', '33': 'Zip Dây tơ hồng', '34': 'Thane Dũng sĩ Diệt Yêu', '35': 'Hayate Tu Di Thánh Đế', '36': 'Ignis Vì sao con khóc',
  '37': 'Violet Thần long tỷ tỷ (động)', '38': 'Nakroth Thứ nguyên vệ thần (động)', '39': 'Veres Kimono (động)', '40': 'Hayate Tử thần vũ trụ (động)',
  '41': "Tel'Annas Lân quang thánh điệu (động)", '42': 'Lauriel Thứ nguyên vệ thần (động)', '43': "Tel'Annas Tân niên vệ thần (động)", '44': 'Điêu Thuyền Nhật nguyệt thánh linh (động)',
  '45': 'Rouie Linh sứ thời không (động)', '46': 'Valhein Mã hành vạn lý (động)', '47': 'Violet Tiệc bãi biển (động)', '48': 'Capheny Càn nguyên điện chủ (động)',
  '49': 'Airi Bích hải thánh nữ (động)', '50': 'Lauriel Lạc thần (động)', '51': 'Murad Chí tôn thần kiếm (động)',
}
const fileOf = (path: string) => path.split('/').pop() ?? ''
export function skinName(path: unknown): string {
  if (typeof path !== 'string' || !path) return 'Nền mặc định'
  return NAMES[fileOf(path).slice(0, 2)] ?? fileOf(path).replace(/^\d+-|\.\w+$/g, '').replace(/-/g, ' ')
}
/** Focal points for clips no page uses by default: [desktop, mobile]. */
const FOCUS: Record<string, [string, string]> = { '05-Tranh-dong/51-Murad-Chi-Ton-Than-Kiem.webp': ['70% 0%', '86% 0%'] }
export type ArtPlacement = keyof typeof art
/** Picture and focal points for a placement; a replacement reuses the focal points tuned for the same picture. */
export function artOf(placement: ArtPlacement, override?: string): { path: string; desktop: string; mobile: string } {
  const own = art[placement] as [string, number, string, string]
  // Looks published before the PNG files became WebP still store the old name.
  override = override?.replace(/\.png$/, '.webp')
  if (!override || !SKINS[override] || override === own[0]) return { path: own[0], desktop: own[2], mobile: own[3] }
  const tuned = (Object.values(art) as [string, number, string, string][]).find(a => a[0] === override)
  const focus = FOCUS[override]
  return { path: override, desktop: tuned?.[2] ?? focus?.[0] ?? '50% 20%', mobile: tuned?.[3] ?? focus?.[1] ?? '50% 20%' }
}
