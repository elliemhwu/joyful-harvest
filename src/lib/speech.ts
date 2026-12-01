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

const supported = typeof window !== 'undefined' && 'speechSynthesis' in window

let voice: SpeechSynthesisVoice | undefined
let current: SpeechSynthesisUtterance | null = null
let unlocked = false

function pickVoice() {
  const english = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang))
  const us = english.filter(v => /^en[-_]US/i.test(v.lang))
  voice = us.find(v => v.localService) ?? us[0] ?? english.find(v => v.localService) ?? english[0]
}

/** Says nothing, from inside a tap, so iOS lets the page speak later on its own. */
function unlock() {
  if (unlocked) return
  unlocked = true
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  speechSynthesis.speak(u)
}

if (supported) {
  pickVoice()
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice)
  // Capture phase, so this runs inside the very tap that, say, opens the cards.
  for (const type of ['touchend', 'click', 'keydown'] as const) {
    document.addEventListener(type, unlock, { capture: true, once: true, passive: true })
  }
}

export function speak(text: string, rate = 0.9) {
  if (!supported || !text.trim()) return
  const synth = speechSynthesis
  const busy = synth.speaking || synth.pending
  if (busy) synth.cancel()
  // Chrome on Android sometimes leaves the queue paused.
  synth.resume()

  const u = new SpeechSynthesisUtterance(text)
  u.lang = voice?.lang ?? 'en-US'
  u.rate = rate
  if (voice) u.voice = voice
  current = u
  u.onend = u.onerror = () => { if (current === u) current = null }

  if (busy) setTimeout(() => { if (current === u) synth.speak(u) }, 80)
  else synth.speak(u)
}

export function canSpeak() {
  return supported
}
