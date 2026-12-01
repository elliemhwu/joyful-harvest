// Text-to-speech uses voices installed on the phone, so it usually works offline.
//
// iPhone (Safari and home-screen apps) has a few rules this works around:
// - A page may only start talking after it has spoken once inside a tap, so the
//   first tap anywhere "unlocks" speech with a silent utterance. After that,
//   reading a card aloud when it appears works without a tap.
// - An utterance queued in the same moment as cancel() is dropped, so after
//   stopping one word we wait a moment before saying the next.
// - The voice list is empty at first and fills in later (voiceschanged).
// - An utterance can be garbage-collected mid-sentence unless something holds it.
// - Web audio is muted by the silent switch. iOS 17+ lets a page declare its audio
//   as "playback" (like a music app), which ignores the switch for web audio; it may
//   or may not cover speech, so it is set where available and otherwise harmless.

import { getKv, setKv } from './db'

const supported = typeof window !== 'undefined' && 'speechSynthesis' in window
const VOICE_KEY = 'voice'

let voice: SpeechSynthesisVoice | undefined
let current: { u: SpeechSynthesisUtterance; onStop?: () => void } | null = null
let unlocked = false
/** The voice picked in 設定 (its voiceURI), or null for automatic. */
let chosen: string | null = null
const listeners = new Set<() => void>()

// Apple ships joke and character voices alongside the real ones. The joke voices are
// left out entirely (they sound odd and may ignore the speed); character voices go last.
const NOVELTY = new Set(['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Fred', 'Good News',
  'Jester', 'Junior', 'Kathy', 'Organ', 'Ralph', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox'])
const CHARACTER = ['Eddy', 'Flo', 'Grandma', 'Grandpa', 'Reed', 'Rocko', 'Sandy', 'Shelley']
const baseName = (v: SpeechSynthesisVoice) => v.name.replace(/\s*\(.*\)$/, '').trim()

/** Lower is better: Samantha, the system default, other natural voices; US before other accents. */
export function voiceRank(v: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'default'>) {
  const name = baseName(v as SpeechSynthesisVoice)
  const us = /^en[-_]US/i.test(v.lang) ? 0 : 1
  if (CHARACTER.includes(name)) return 30 + us
  if (name === 'Samantha') return us
  if (v.default) return 2 + us
  return 10 + us
}

/** Natural English voices installed on this device, best first. */
export function englishVoices(): SpeechSynthesisVoice[] {
  if (!supported) return []
  return speechSynthesis.getVoices()
    .filter(v => /^en[-_]/i.test(v.lang) && !NOVELTY.has(baseName(v)))
    .sort((a, b) => voiceRank(a) - voiceRank(b) || a.name.localeCompare(b.name))
}

// Some voices ignore the speed setting, so the student can pick another in 設定.
function pickVoice() {
  const english = englishVoices()
  voice = english.find(v => v.voiceURI === chosen) ?? english[0]
  listeners.forEach(f => f())
}

export const currentVoice = () => voice
export const voiceChoice = () => chosen

export async function setVoiceChoice(uri: string | null) {
  chosen = uri
  pickVoice()
  await setKv(VOICE_KEY, uri)
}

/** Runs when the voice list or the chosen voice changes; returns an unsubscribe. */
export function onVoicesChange(f: () => void) {
  listeners.add(f)
  return () => { listeners.delete(f) }
}

function playbackSession() {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  try { if (session && session.type !== 'playback') session.type = 'playback' } catch { /* not supported */ }
}

/** Says nothing, from inside a tap, so iOS lets the page speak later on its own. */
function unlock() {
  if (unlocked) return
  unlocked = true
  playbackSession()
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  speechSynthesis.speak(u)
}

if (supported) {
  playbackSession()
  pickVoice()
  void getKv<string | null>(VOICE_KEY, null).then(uri => { chosen = uri; pickVoice() })
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice)
  // Capture phase, so this runs inside the very tap that, say, opens the cards.
  for (const type of ['touchend', 'click', 'keydown'] as const) {
    document.addEventListener(type, unlock, { capture: true, once: true, passive: true })
  }
}

/** Stops whatever is being said (its onStop runs, onEnd does not). */
export function stopSpeech() {
  if (!supported) return
  const was = current
  current = null
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel()
  was?.onStop?.()
}

/**
 * Says text. onEnd runs only if it finished on its own; onStop runs if something
 * else cut it off (another word, or stopSpeech), so a paragraph player can pause.
 */
export function speak(text: string, rate = 0.9, handlers: { onEnd?: () => void; onStop?: () => void } = {}) {
  if (!supported || !text.trim()) return
  const synth = speechSynthesis
  const was = current
  const busy = synth.speaking || synth.pending
  current = null
  if (busy) synth.cancel()
  was?.onStop?.()
  // Chrome on Android sometimes leaves the queue paused.
  synth.resume()

  const u = new SpeechSynthesisUtterance(text)
  u.lang = voice?.lang ?? 'en-US'
  u.rate = rate
  if (voice) u.voice = voice
  const me = { u, onStop: handlers.onStop }
  current = me
  u.onend = () => {
    if (current !== me) return
    current = null
    handlers.onEnd?.()
  }
  u.onerror = e => {
    if (current !== me) return
    current = null
    // A cancel from outside (e.g. the system) counts as stopped, anything else as done.
    if (e.error === 'interrupted' || e.error === 'canceled') handlers.onStop?.()
    else handlers.onEnd?.()
  }

  if (busy) setTimeout(() => { if (current === me) synth.speak(u) }, 80)
  else synth.speak(u)
}

export function canSpeak() {
  return supported
}
