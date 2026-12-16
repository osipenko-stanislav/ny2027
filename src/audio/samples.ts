// Matched by loudest 400 ms window. Preserve headroom for the short paper
// and pool transients. All recordings are local, see public/audio/credits.txt.
const levels = {
  paper: .027, ticket: .048, pool: .043, toast: .023, train: .021,
  horn: .019, station: .022, bells: .026, record: .025, key: .03, latch: .03,
  chess: .032, pearl: .023, gift: .072, ink: .028,
}
type Sample = keyof typeof levels
const buffers = new Map<Sample, AudioBuffer>()

const pending = new Map<Sample, Promise<void>>()
function loadSample(context: AudioContext, name: Sample) {
  if (buffers.has(name)) return Promise.resolve()
  const existing = pending.get(name)
  if (existing) return existing
  const task = fetch('/audio/' + name + '.mp3').then(async response => {
    if (response.ok) buffers.set(name, await context.decodeAudioData(await response.arrayBuffer()))
  }).catch(() => {}).finally(() => { pending.delete(name) })
  pending.set(name, task)
  return task
}
export function prepareSamples(context: AudioContext) {
  void loadSample(context, 'ticket')
  void loadSample(context, 'paper')
}
export async function prepareMapSamples(context: AudioContext) {
  const names = Object.keys(levels) as Sample[]
  for (let i = 0; i < names.length; i += 2) {
    await Promise.all(names.slice(i, i + 2).map(name => loadSample(context, name)))
  }
}

const objects: Record<string, Sample> = {
  '0:1907': 'train', '0:2143': 'station', '0:1648': 'pool', '0:2149': 'toast',
  '0:2172': 'record', '0:1647': 'chess', '0:1646': 'key', '0:1649': 'latch',
  '0:2335': 'latch', '0:2324': 'latch', '0:2294': 'ink', '0:2334': 'ink',
  '0:1561': 'ink', '0:1562': 'pearl', '0:1551': 'pearl',
  '0:2367': 'paper', '0:2368': 'paper',
  '0:2293': 'ticket', '0:1819': 'ticket', '0:2206': 'paper', '0:2337': 'bells',
  '0:1667': 'bells', '0:1736': 'bells', '0:2376': 'bells', '0:1871': 'pearl',
  '0:2318': 'pearl', '0:1821': 'bells', '0:2021': 'bells', '0:2150': 'ink', '0:2352': 'horn',
  bell: 'bells', 'login-envelope': 'ticket',
}

export function objectSample(id: string, motion?: string): Sample | undefined {
  if (motion === 'envelope') return objects[id] ?? 'ticket'
  if (['login-fan', '0:1859', '0:1864', '0:1896', '0:2019',
    '0:2098', '0:2377', '0:2390', '0:2396', '0:1678', '0:2399', '0:1869',
    '0:1731', '0:1782', '0:1804', '0:2014'].includes(id)) return 'paper'
  return objects[id]
}

type Voice = { name: Sample; gain: GainNode; source: AudioBufferSourceNode; start: number }
let object: Voice | undefined
let reward: Voice | undefined

function fade(voice: Voice | undefined, now: number) {
  if (!voice) return
  voice.gain.gain.setTargetAtTime(0, now, .018)
  voice.source.stop(now + .1)
}

export function stopSamples(context: AudioContext) {
  fade(object, context.currentTime)
  fade(reward, context.currentTime)
  object = reward = undefined
}

export function playSample(context: AudioContext, master: GainNode, name: Sample, clicked = false) {
  const buffer = buffers.get(name)
  if (!buffer) { void loadSample(context, name); return 0 }
  const now = context.currentTime
  const isGift = name === 'gift'
  if (isGift) {
    fade(reward, now)
    // Leave the object audible under the reward, especially on touch.
    if (object) object.gain.gain.setTargetAtTime(levels[object.name] * .65, now + .14, .08)
  } else {
    // A quick click after hover accents the current sound instead of replaying it.
    if (object?.name === name && now - object.start < .35) {
      if (clicked) object.gain.gain.setTargetAtTime(levels[name] * 1.4, now, .012)
      return Math.max(.1, buffer.duration / object.source.playbackRate.value - (now - object.start))
    }
    fade(object, now)
  }
  const source = context.createBufferSource()
  source.buffer = buffer
  if (name === 'paper' || name === 'ticket' || name === 'bells') {
    source.playbackRate.value = .93 + Math.random() * .14
  }
  const gain = context.createGain()
  gain.gain.value = levels[name] * (clicked ? 1.4 : 1)
  source.connect(gain).connect(master)
  const voice = { source, gain, name, start: now }
  if (isGift) reward = voice
  else object = voice
  source.onended = () => {
    if (object === voice) object = undefined
    if (reward === voice) reward = undefined
  }
  source.start(now)
  return buffer.duration / source.playbackRate.value
}
