const SIZE = 256
const MAX_BYTES = 15 * 1024 * 1024

/** Cắt vuông ở giữa, thu nhỏ và xuất JPEG. Ảnh vẽ lại nên không còn vị trí chụp hay dữ liệu ẩn khác. */
export async function squareImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Hãy chọn một file ảnh.')
  if (file.size > MAX_BYTES) throw new Error('Ảnh quá lớn. Hãy chọn ảnh dưới 15 MB.')
  const source = await createImageBitmap(file).catch(() => {
    throw new Error('Không đọc được ảnh này. Hãy chọn ảnh JPG, PNG hoặc WebP.')
  })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const context = canvas.getContext('2d')
  const side = Math.min(source.width, source.height)
  if (!context || !side) throw new Error('Trình duyệt không xử lý được ảnh này.')
  context.imageSmoothingQuality = 'high'
  context.fillStyle = '#0b1a31' // nền cho ảnh trong suốt
  context.fillRect(0, 0, SIZE, SIZE)
  context.drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, SIZE, SIZE)
  source.close()
  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => (blob ? resolve(blob) : reject(new Error('Trình duyệt không xử lý được ảnh này.'))), 'image/jpeg', 0.86))
}
