import { useState, type ImgHTMLAttributes } from 'react'
import { SKIN_VIDEOS, SKIN_VIDEOS_SMALL, SKINS } from '../../platform/skins'

function motionAllowed(): boolean {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
  return !saveData && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

const smallScreen = () => Boolean(window.matchMedia?.('(max-width: 767px), (max-height: 500px)').matches)

/** Decorative still that gives way to its clip once the clip plays. Both take the same box from CSS (`img, video`). */
export function MotionArt({ path, motion = true, style, ...img }: { path: string; motion?: boolean } & Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt'>) {
  const [playing, setPlaying] = useState('')
  const [failed, setFailed] = useState('')
  const [clips] = useState(() => smallScreen() ? { ...SKIN_VIDEOS, ...SKIN_VIDEOS_SMALL } : SKIN_VIDEOS)
  const video = motion && path !== failed && motionAllowed() ? clips[path] : undefined
  const state = video && playing === path ? 'playing' : undefined
  return <>
    <img {...img} src={SKINS[path]} alt="" style={style} data-motion={state} />
    {video && <video
      key={path}
      src={video}
      className={img.className}
      autoPlay
      muted
      loop
      playsInline
      disablePictureInPicture
      tabIndex={-1}
      style={style}
      data-motion={state}
      onPlaying={() => setPlaying(path)}
      onError={() => setFailed(path)}
    />}
  </>
}
