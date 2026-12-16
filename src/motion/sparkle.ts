import type { ObjectMotion } from './presets'
import { easeInOut, easeOut, reducedMotionQuery } from './tokens'

export function createSparkle(element: HTMLElement, options: ObjectMotion) {
  let animation: Animation | undefined
  let visible = true
  const reduced = matchMedia(reducedMotionQuery)
  function stop() {
    animation?.cancel()
    animation = undefined
  }
  function setHovered(hovered: boolean) {
    if (reduced.matches) {
      stop()
      return
    }
    if (!hovered) return
    const style = getComputedStyle(element)
    const from = { transform: style.transform, easing: `cubic-bezier(${easeOut})` }
    stop()
    animation = element.animate([
      from,
      { transform: `scale(${options.scale ?? 1.18})`, offset: 0.4, easing: `cubic-bezier(${easeInOut})` },
      { transform: 'scale(1)' },
    ], { duration: options.duration ?? 800, delay: options.delay ?? 0 })
    if (!visible) animation.pause()
  }
  reduced.addEventListener('change', stop)
  return {
    setHovered,
    setVisible(next: boolean) {
      visible = next
      if (!animation || animation.playState === 'finished') return
      if (visible && !reduced.matches) animation.play()
      else animation.pause()
    },
    dispose() { stop(); reduced.removeEventListener('change', stop) },
  }
}
