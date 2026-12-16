const backgroundLufs = -53.5 + 20 * Math.log10(1.15)
const tracks = [
  { url: new URL('../../music/Winter Syncopation.mp3', import.meta.url).href, lufs: -15 },
  { url: new URL("../../music/Moscow New Year's Eve.mp3", import.meta.url).href, lufs: -15.5 },
  { url: new URL("../../music/New Year's Eve at the Station.mp3", import.meta.url).href, lufs: -15.4 },
]
const crossfade = 5

export function createMusic(context: AudioContext, master: GainNode) {
  const fade = context.createGain()
  const duck = context.createGain()
  fade.gain.value = 0
  fade.connect(duck).connect(master)

  const playlist = tracks.map(({ url, lufs }, index) => {
    const audio = new Audio()
    audio.preload = 'none'
    audio.src = url
    const gain = context.createGain()
    const level = 10 ** ((backgroundLufs - lufs) / 20)
    gain.gain.value = index === 0 ? level : 0
    context.createMediaElementSource(audio).connect(gain).connect(fade)
    return { audio, gain: gain.gain, level }
  })

  let current = 0
  let active = false
  let mixing = false
  const nextIndex = () => (current + 1) % playlist.length

  function play(audio: HTMLAudioElement) {
    if (!active || !audio.paused) return
    void audio.play().catch(() => { /* A later user gesture can retry playback. */ })
  }

  function updateMix() {
    const from = playlist[current]
    const remaining = from.audio.duration - from.audio.currentTime
    if (!active || !Number.isFinite(remaining) || remaining > 16) return
    const to = playlist[nextIndex()]
    if (to.audio.preload !== 'auto') to.audio.preload = 'auto'
    if (remaining > crossfade) return
    if (!mixing) {
      mixing = true
      play(to.audio)
    }
    // Follow the media clock so pausing midway preserves both tracks' positions.
    if (to.audio.paused || to.audio.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return
    const angle = Math.max(0, 1 - remaining / crossfade) * Math.PI / 2
    const now = context.currentTime
    from.gain.setTargetAtTime(from.level * Math.cos(angle), now, .12)
    to.gain.setTargetAtTime(to.level * Math.sin(angle), now, .12)
  }

  playlist.forEach((track, index) => {
    track.audio.addEventListener('timeupdate', () => {
      if (index === current) updateMix()
    })
    track.audio.addEventListener('ended', () => {
      if (index !== current) return
      track.gain.setValueAtTime(0, context.currentTime)
      track.audio.currentTime = 0
      current = nextIndex()
      mixing = false
      const next = playlist[current]
      next.gain.setTargetAtTime(next.level, context.currentTime, .12)
      play(next.audio)
    })
  })

  let releaseAt = 0
  return {
    resume() {
      if (document.hidden) return
      if (!active) fade.gain.setTargetAtTime(1, context.currentTime, .65)
      active = true
      play(playlist[current].audio)
      if (mixing) play(playlist[nextIndex()].audio)
    },
    pause() {
      active = false
      for (const track of playlist) track.audio.pause()
      fade.gain.setValueAtTime(0, context.currentTime)
    },
    soften(seconds: number) {
      const now = context.currentTime
      // A shorter cue must not end the dip for a train or a musical phrase.
      const until = now + Math.max(.32, seconds)
      if (until <= releaseAt) return
      releaseAt = until
      duck.gain.cancelScheduledValues(now)
      duck.gain.setTargetAtTime(.44, now, .025)
      duck.gain.setTargetAtTime(1, until, .42)
    },
  }
}
