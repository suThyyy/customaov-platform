import { CREST_COLORS, crestLetters, hashOf, layoutLetters } from './monogram'

/* Thân logo: bốn dáng cắt từ góc cánh chữ V của logo CustomAOV, nghiêng về trước. */
const BODIES = [
  { body: 'M22 6H98L88 74L50 98L8 74Z', box: [13, 15, 80, 54], accent: 'M14 78L50 101L83 80L82 87L50 107L13 85Z' },
  { body: 'M24 14H104L86 86H4Z', box: [10, 23, 86, 54], accent: 'M4 92H85L83 99H2ZM106 14H112L94 86H88Z' },
  { body: 'M14 12H60L66 4H100L88 62L52 100L4 62Z', box: [9, 16, 84, 50], accent: 'M2 68L52 108L56 104L4 62Z' },
  { body: 'M8 22L52 4L102 22L92 84H60L50 98L40 84H0Z', box: [5, 26, 90, 52], accent: 'M0 88H37L46 101H8ZM63 88H92L89 101H54Z' },
] as const

const DARK = '#0b1a31'

/** Logo mặc định của đội: chữ cái từ tên, dáng và màu cố định theo id. Trang trí, tên đội luôn hiện bên cạnh. */
export function TeamCrest({ name, id, className }: { name: string; id: string; className?: string }) {
  const hash = hashOf(id)
  const { body, box: [x, y, w, h], accent } = BODIES[hash % BODIES.length]
  const [fill, ink, spot] = CREST_COLORS[(hash >>> 4) % CREST_COLORS.length]
  const { parts, width } = layoutLetters(crestLetters(name))
  const scale = Math.min(w / (width + 19), h / 78) // chừa phần nghiêng và bóng chữ
  return (
    <svg viewBox="-4 0 120 112" aria-hidden className={className}>
      <path d={accent} fill={spot} />
      <path d={body} fill={fill} />
      <g fill="none" strokeWidth={15} strokeMiterlimit={3}
        transform={`translate(${x + w / 2} ${y + h / 2}) skewX(-10) scale(${scale}) translate(${-width / 2} -36)`}>
        {[[ink === DARK ? spot : DARK, 6], [ink, 0]].map(([stroke, shift]) => parts.map((part, i) =>
          <path key={`${shift}-${i}`} stroke={String(stroke)} d={part.path} transform={`translate(${part.x + Number(shift)} ${shift})`} />))}
      </g>
    </svg>
  )
}

/**
 * Hai nửa cánh chữ V của logo CustomAOV: bên xanh trái, bên đỏ phải, đứng đối nhau thì ghép thành logo.
 * Xanh ba lông vũ, đỏ hai vuốt, nên vẫn phân biệt được khi không nhìn màu.
 */
export function SideMark({ side, className }: { side: 'blue' | 'red'; className?: string }) {
  return (
    <svg viewBox="0 0 120 112" aria-hidden className={className}>
      {side === 'blue' ? <>
        <path fill="#2f86ff" d="M2 6L84 34L106 70L50 52Z" />
        <path fill="#8cc4ff" d="M20 50L76 68L108 80L112 90L58 78Z" />
        <path fill="#2f86ff" d="M44 80L112 98V111L78 104Z" />
        <path fill="#fbc657" d="M114 2V62L94 32Z" />
      </> : <>
        <path fill="#f23847" d="M118 6L36 32L6 76V94L40 60L82 48L70 72L100 42Z" />
        <path fill="#ff8d86" d="M88 58L44 70L6 102V111L50 100L38 110L74 92Z" />
        <path fill="#fbc657" d="M6 2V62L26 32Z" />
      </>}
    </svg>
  )
}
