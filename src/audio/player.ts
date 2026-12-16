import { createMusic } from './music'
import { suspensionById } from '../motion/presets'
import { objectSample, playSample, prepareSamples, prepareMapSamples, stopSamples } from './samples'
import {
  crinkleSound, glintSound, glassesSound,
  bellSound, chimeSound, closeSound, errorSound, openSound, revealSound, selectSound,
  starSound, successSound, tapSound, typeSound, unlockSound, whisperSound,
} from './sounds'

const cues = {
  glasses: [glassesSound, .34, 1],
  glint: [glintSound, 2, 1],
  crinkle: [crinkleSound, 10, 1],
  hover: [whisperSound, 0.55, 1],
  ornament: [bellSound, 0.13, 1],
  sparkle: [starSound, 0.11, 0.75],
  tap: [tapSound, 0.45, 1],
  digit: [typeSound, 0.32, 1],
  accepted: [unlockSound, 0.5, 1],
  arrival: [chimeSound, 0.56, 0.75],
  gift: [revealSound, 0.65, 1],
  drawer: [openSound, 0.75, 1],
  close: [closeSound, 0.55, 1],
  select: [selectSound, 0.4, 1],
  saved: [successSound, 0.55, 1],
  error: [errorSound, 0.4, 1],
} as const

const preferenceKey = 'ny2027:sound'
let enabled = true
try {
  enabled = localStorage.getItem(preferenceKey) !== 'off'
} catch { /* Storage can be blocked in private browsing. */ }

let context: AudioContext | undefined
let master: GainNode | undefined
let effects: GainNode | undefined
let music: ReturnType<typeof createMusic> | undefined
let nextHover = 0

let mapReady = false
export function prepareMapAudio() {
  mapReady = true
  if (context && enabled) void prepareMapSamples(context)
}
export function syncMusicVisibility() {
  if (document.hidden || !enabled) music?.pause()
  else music?.resume()
}

export function soundEnabled() {
  return enabled
}

// Only call from a user gesture. Hover and async callbacks never create a context.
export function unlockAudio() {
  if (!enabled || !window.AudioContext) return
  try {
    if (!context || context.state === 'closed') {
      context = new AudioContext({ latencyHint: 'interactive' })
      master = context.createGain()
      master.connect(context.destination)
      effects = context.createGain()
      effects.gain.value = 10 ** (3 / 20) // +3 dB for synthesized and recorded effects
      effects.connect(master)
      prepareSamples(context)
      if (mapReady) void prepareMapSamples(context)
      music = createMusic(context, master)
    }
    if (context.state !== 'running') void context.resume().catch(() => {})
    music?.resume()
  } catch { /* Audio is optional. */ }
}

export function playSound(cue: keyof typeof cues, rate = 1) {
  if (!enabled || !context || !effects || document.hidden || context.state !== 'running') return
  const [sound, volume, pitch] = cues[cue]
  try {
    if (cue === 'gift') {
      const duration = playSample(context, effects, 'gift')
      if (duration) return music?.soften(duration)
    }
    if (cue === 'close') stopSamples(context)
    music?.soften(sound.duration / (pitch * rate))
    sound.play(context, effects, volume, pitch * rate)
  } catch { /* An unavailable audio device must not interrupt the action. */ }
}

// Five notes around the record player, tuned from the bell’s E5.
const notes = ['0:2173', '0:2177', '0:2181', '0:2185', '0:2189']
const semitones = [-4, -2, 0, 3, 5]

function playObject(id: string, type: string | undefined, clicked: boolean) {
  if (!enabled || !context || !effects || document.hidden || context.state !== 'running') return
  if (id === '0:2369') return playSound('glasses')
  const group = suspensionById.get(id)
  const sample = objectSample(group?.ids[0] ?? id, type)
  const note = notes.indexOf(id)
  if (note >= 0) return playSound('ornament', 2 ** (semitones[note] / 12))
  if (!clicked && type === 'rosette') return playSound('crinkle')
  try {
    const duration = sample && playSample(context, effects, sample, clicked)
    if (duration) return music?.soften(duration)
  } catch { /* Use a synthesized cue when a clip cannot play. */ }
  if (type === 'sparkle' || id === '0:1551') playSound(clicked ? 'sparkle' : 'glint')
  else if (type === 'envelope' || type === 'rosette' || sample === 'paper') playSound('crinkle')
  else if (type === 'ornament') playSound('ornament')
  else playSound(clicked ? 'tap' : 'hover')
}

export function playHover(type: string | undefined, id = '') {
  const now = performance.now()
  if (now < nextHover) return
  nextHover = now + (type === 'ornament' || type === 'sparkle' ? 280 : 160)
  playObject(id, type, false)
}

export function playObjectClick(id: string, type?: string) {
  playObject(id, type, true)
}

export function setSoundEnabled(next: boolean) {
  enabled = next
  if (enabled) unlockAudio()
  else if (context) {
    stopSamples(context)
    music?.pause()
  }
  if (master && context) master.gain.setTargetAtTime(enabled ? 1 : 0, context.currentTime, 0.005)
  try {
    localStorage.setItem(preferenceKey, enabled ? 'on' : 'off')
  } catch { /* Keep the preference in memory for this visit. */ }
  if (enabled) playSound('select')
}
