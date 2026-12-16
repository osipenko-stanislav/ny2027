import { motionConfig, type SpringMotionType } from './presets'
import { reducedMotionQuery, springs } from './tokens'

const POSITION_EPSILON = 0.001
const VELOCITY_EPSILON = 0.005
const reducedMotion = matchMedia(reducedMotionQuery)

export type SpringMotion = {
  setHovered: (hovered: boolean) => void
  setVisible: (visible: boolean) => void
  dispose: () => void
}

export function createSpringMotion(
  element: HTMLElement,
  type: SpringMotionType,
): SpringMotion {
  return runSpring(type, position => {
    if (type === 'envelope') {
      const translateY = -position * motionConfig.amplitude * 0.7
      const rotate = position * motionConfig.amplitude * 0.65
      const scale = 1 + position * 0.045
      element.style.transform = `translateY(${translateY}px) rotate(${rotate}deg) scale(${scale})`
    } else if (type === 'rosette') {
      const rotate = position * motionConfig.amplitude
      const scale = 1 + position * 0.025
      element.style.transform = `rotate(${rotate}deg) scale(${scale})`
    } else if (type === 'tilt') {
      element.style.transform = `rotate(${position * 5}deg)`
    } else {
      element.style.transform = `rotate(${position}deg)`
    }
  }, () => element.style.removeProperty('transform'))
}

export function createSuspension(parts: { image: HTMLElement; direction: number }[], radius: number) {
  // Limit lateral travel for the longest cords.
  const scale = Math.min(1, 420 / radius)
  return runSpring('ornament', angle => {
    for (const { image, direction } of parts) {
      image.style.transform = `rotate(${angle * scale * direction}deg)`
    }
  }, () => {
    for (const { image } of parts) image.style.removeProperty('transform')
  })
}

function runSpring(type: SpringMotionType, paint: (position: number) => void, cleanup: () => void): SpringMotion {
  const { mass, stiffness, damping } = type === 'ornament'
    ? motionConfig.pendulum
    : type === 'tilt' || type === 'rosette' ? springs.mouse : springs.layout
  let position = 0
  let velocity = 0
  let target = 0
  let frame = 0
  let lastTimestamp = 0
  let disposed = false
  let visible = true

  function atRest() {
    return Math.abs(position - target) < POSITION_EPSILON
      && Math.abs(velocity) < VELOCITY_EPSILON
  }

  function stopAtRest() {
    position = target
    velocity = 0
    frame = 0
    lastTimestamp = 0
    paint(position)
  }

  function integrate(elapsed: number) {
    const step = elapsed / 1000 / motionConfig.integrationSteps
    for (let index = 0; index < motionConfig.integrationSteps; index++) {
      const acceleration = (stiffness * (target - position) - damping * velocity) / mass
      velocity += acceleration * step
      position += velocity * step
    }
  }

  function tick(timestamp: number) {
    if (disposed) return

    const elapsed = Math.min(Math.max(timestamp - lastTimestamp, 0), motionConfig.maxDeltaMs)
    lastTimestamp = timestamp
    integrate(elapsed)

    paint(position)
    if (atRest()) {
      stopAtRest()
      return
    }
    frame = requestAnimationFrame(tick)
  }

  function wake() {
    if (!frame && !disposed && visible && !reducedMotion.matches && !atRest()) {
      lastTimestamp = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }

  function settleForReducedMotion() {
    if (!reducedMotion.matches) {
      wake()
      return
    }
    if (frame) cancelAnimationFrame(frame)
    if (type === 'ornament') {
      target = 0
      position = 0
    } else position = 0
    velocity = 0
    frame = 0
    lastTimestamp = 0
    paint(position)
  }

  function setHovered(hovered: boolean) {
    if (type === 'ornament') {
      if (!hovered) return
      target = 0
      if (!reducedMotion.matches) {
        const impulse = motionConfig.amplitude
          * Math.sqrt(stiffness / mass)
          * 1.45
        // Bound the energy from repeated entries while the ornament is still swinging.
        const speedLimit = Math.sqrt(Math.max(0, impulse ** 2 - stiffness / mass * position ** 2))
        velocity = Math.min(velocity + impulse, speedLimit)
      }
    } else {
      target = hovered ? 1 : 0
    }

    if (reducedMotion.matches) {
      settleForReducedMotion()
      return
    }
    wake()
  }

  reducedMotion.addEventListener('change', settleForReducedMotion)
  paint(position)

  return {
    setHovered,
    setVisible(next) {
      visible = next
      if (!visible) {
        if (frame) cancelAnimationFrame(frame)
        frame = 0
        lastTimestamp = 0
      } else wake()
    },
    dispose() {
      disposed = true
      if (frame) cancelAnimationFrame(frame)
      reducedMotion.removeEventListener('change', settleForReducedMotion)
      cleanup()
    },
  }
}
