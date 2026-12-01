import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { getKv, setKv } from './db'
import { speak, stopSpeech } from './speech'

export const SPEEDS = [
  { label: '0.7×', rate: 0.7 },
  { label: '0.85×', rate: 0.85 },
  { label: '1×', rate: 1 },
] as const
const RATE_KEY = 'readRate'
const DEFAULT_RATE = 1

/** A saved speed from an older version snaps to the nearest current one. */
export function nearestSpeed(rate: number) {
  return SPEEDS.reduce((best, s) => Math.abs(s.rate - rate) < Math.abs(best - rate) ? s.rate : best, SPEEDS[0].rate as number)
}

export type PlayerStatus = 'idle' | 'playing' | 'paused'

/**
 * Reads a paragraph sentence by sentence. Pause stops at the current sentence and
 * play starts it again (iOS's own pause/resume is unreliable). Leaving the page
 * stops it; reading a single word aloud pauses it.
 */
export function useReadAloud(sentences: string[]) {
  const rate = nearestSpeed(useLiveQuery(() => getKv<number>(RATE_KEY, DEFAULT_RATE)) ?? DEFAULT_RATE)
  const [status, setStatus] = useState<PlayerStatus>('idle')
  const [at, setAt] = useState(0)

  useEffect(() => () => stopSpeech(), [])

  const say = (i: number, r: number) => {
    if (i >= sentences.length) { setStatus('idle'); setAt(0); return }
    speak(sentences[i], r, {
      onEnd: () => say(i + 1, r),
      onStop: () => setStatus(s => s === 'playing' ? 'paused' : s),
    })
    // After speak(): stopping the previous sentence marks it paused, this wins.
    setAt(i)
    setStatus('playing')
  }

  return {
    status, at, rate,
    play: () => say(status === 'idle' ? 0 : at, rate),
    pause: () => { stopSpeech(); setStatus('paused') },
    stop: () => { stopSpeech(); setStatus('idle'); setAt(0) },
    setRate: (r: number) => {
      void setKv(RATE_KEY, r)
      // A new speed applies at once: the current sentence starts again at that speed.
      if (status === 'playing') say(at, r)
    },
  }
}
