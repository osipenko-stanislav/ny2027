import { useLayoutEffect, type RefObject } from 'react'
import { cameraTransform, clampCamera, moveCamera, viewportScale } from '../map-engine/camera'
import type { World } from '../scene/manifest'

const DRAG_THRESHOLD = 6
const INERTIA_TIME_CONSTANT = 155
const MAX_SPEED = 2.6
const STOP_SPEED = 0.025
const RELEASE_WINDOW = 80

type Point = { x: number; y: number; time: number }
type Drag = {
  id: number
  target: Element
  start: Point
  last: Point
  samples: Point[]
  dragged: boolean
}

const pointerPoint = (event: PointerEvent) => ({
  x: event.clientX, y: event.clientY, time: event.timeStamp,
})

export function useMapDrag(
  viewportRef: RefObject<HTMLElement | null>,
  sceneRef: RefObject<HTMLDivElement | null>,
  world: World,
) {
  useLayoutEffect(() => {
    const el = viewportRef.current
    const scene = sceneRef.current
    if (!el || !scene) return
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    const measure = () => ({ width: el.clientWidth, height: el.clientHeight })
    let viewport = measure()
    let camera = { x: world.width / 2, y: world.height / 2, scale: viewportScale(viewport, world) }
    let gesture: Drag | undefined
    let momentum: { x: number; y: number; time: number } | undefined
    let centering: { from: typeof camera; to: typeof camera; start: number; duration: number } | undefined
    let frame = 0
    let suppressClick = false
    let lastTransform = ''

    function paint() {
      const transform = cameraTransform(camera, viewport)
      if (transform !== lastTransform) {
        scene!.style.transform = transform
        lastTransform = transform
      }
    }

    function pan(x: number, y: number) {
      camera = clampCamera(moveCamera(camera, x, y), viewport, world)
    }

    function stopMomentum() {
      momentum = undefined
      if (el!.dataset.moving === 'inertia') delete el!.dataset.moving
    }

    function stopCentering() {
      centering = undefined
      if (el!.dataset.moving === 'inertia') delete el!.dataset.moving
    }

    function tick(now: number) {
      frame = 0
      if (centering) {
        const { from, to, start, duration } = centering
        const t = Math.min(1, Math.max(0, (now - start) / duration))
        const eased = 1 - (1 - t) ** 3
        camera = t === 1 ? to : { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased, scale: from.scale + (to.scale - from.scale) * eased }
        if (t === 1) stopCentering()
        else schedule()
      } else if (momentum) {
        const dt = Math.max(0, Math.min(now - momentum.time, 48))
        const decay = Math.exp(-dt / INERTIA_TIME_CONSTANT)
        const distance = INERTIA_TIME_CONSTANT * (1 - decay)
        const before = camera
        pan(momentum.x * distance, momentum.y * distance)
        momentum.x = dt > 0 && camera.x === before.x ? 0 : momentum.x * decay
        momentum.y = dt > 0 && camera.y === before.y ? 0 : momentum.y * decay
        momentum.time = now
        if (Math.hypot(momentum.x, momentum.y) < STOP_SPEED) stopMomentum()
        else schedule()
      }
      paint()
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(tick)
    }

    function start(event: PointerEvent) {
      if (gesture || !event.isPrimary || event.button !== 0) return
      stopCentering()
      stopMomentum()
      suppressClick = false
      const point = pointerPoint(event)
      const target = event.target instanceof Element ? event.target : el!
      gesture = { id: event.pointerId, target, start: point, last: point, samples: [point], dragged: false }
      target.setPointerCapture(event.pointerId)
    }

    function move(event: PointerEvent) {
      const active = gesture
      if (active?.id !== event.pointerId) return
      const point = pointerPoint(event)
      if (!active.dragged) {
        if (Math.hypot(point.x - active.start.x, point.y - active.start.y) < DRAG_THRESHOLD) return
        active.dragged = true
        el!.dataset.moving = 'drag'
      }
      pan(point.x - active.last.x, point.y - active.last.y)
      active.last = point
      active.samples.push(point)
      while (active.samples.length > 2 && point.time - active.samples[1].time >= RELEASE_WINDOW) {
        active.samples.shift()
      }
      schedule()
    }

    function cancelGesture(releaseCapture = true) {
      const active = gesture
      if (!active) return
      gesture = undefined
      suppressClick = active.dragged
      if (releaseCapture && active.target.hasPointerCapture(active.id)) active.target.releasePointerCapture(active.id)
      delete el!.dataset.moving
    }

    function release(event: PointerEvent) {
      const active = gesture
      if (active?.id !== event.pointerId) return
      if (active.dragged && (active.last.x !== event.clientX || active.last.y !== event.clientY)) move(event)
      cancelGesture(false)
      if (!active.dragged || reducedMotion.matches || event.timeStamp - active.last.time >= RELEASE_WINDOW) return
      const first = active.samples[0]
      const duration = Math.max(event.timeStamp - first.time, 8)
      const x = (active.last.x - first.x) / duration
      const y = (active.last.y - first.y) / duration
      const speed = Math.hypot(x, y)
      if (speed < 0.08) return
      const limit = Math.min(1, MAX_SPEED / speed)
      momentum = { x: x * limit, y: y * limit, time: performance.now() }
      el!.dataset.moving = 'inertia'
      schedule()
    }

    function cancel(event: PointerEvent) {
      if (event.pointerId === gesture?.id) cancelGesture()
    }

    function click(event: MouseEvent) {
      if (!suppressClick || event.detail === 0) return
      suppressClick = false
      event.preventDefault()
      event.stopImmediatePropagation()
    }

    function resize() {
      const next = measure()
      if (next.width === viewport.width && next.height === viewport.height) return
      cancelGesture()
      stopMomentum()
      stopCentering()
      viewport = next
      camera = clampCamera({ ...camera, scale: viewportScale(viewport, world) }, viewport, world)
      paint()
    }

    function keydown(event: KeyboardEvent) {
      const step = 100
      switch (event.key) {
        case 'ArrowLeft': pan(step, 0); break
        case 'ArrowRight': pan(-step, 0); break
        case 'ArrowUp': pan(0, step); break
        case 'ArrowDown': pan(0, -step); break
        default: return
      }
      event.preventDefault()
      stopCentering()
      stopMomentum()
      schedule()
    }

    function wheel(event: WheelEvent) {
      if (gesture || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
        || event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) return
      if (!event.deltaX && !event.deltaY) return
      event.preventDefault()
      stopCentering()
      stopMomentum()
      pan(-event.deltaX, -event.deltaY)
      schedule()
    }

    function preventNativeDrag(event: DragEvent) {
      event.preventDefault()
    }

    function onBlur() {
      stopCentering()
      cancelGesture()
      stopMomentum()
    }

    function onMotionPreferenceChange() {
      if (reducedMotion.matches) {
        if (centering) { camera = centering.to; stopCentering(); paint() }
        stopMomentum()
      }
    }

    function recenter() {
      const scale = centering?.to.scale ?? camera.scale
      cancelGesture()
      stopMomentum()
      stopCentering()
      const to = clampCamera({ x: world.width / 2, y: world.height / 2, scale }, viewport, world)
      const distance = Math.hypot(to.x - camera.x, to.y - camera.y) * camera.scale
      if (reducedMotion.matches || (distance < 1 && scale === camera.scale)) { camera = to; paint(); return }
      centering = { from: { ...camera }, to, start: performance.now(), duration: Math.min(800, Math.max(450, distance * .35)) }
      el!.dataset.moving = 'inertia'
      schedule()
    }
    function zoom(direction: number) {
      const base = centering?.to.scale ?? camera.scale
      cancelGesture()
      stopMomentum()
      stopCentering()
      const initial = viewportScale(viewport, world)
      const compact = viewport.width <= 900
      const min = Math.max(initial * (compact ? .75 : .6), viewport.width / world.width, viewport.height / world.height)
      const max = initial * (compact ? 1.5 : 1.75)
      const scale = Math.max(min, Math.min(max, base * (direction > 0 ? 1.05 : 1 / 1.05)))
      const to = clampCamera({ ...camera, scale }, viewport, world)
      if (reducedMotion.matches || scale === camera.scale) { camera = to; paint(); return }
      centering = { from: { ...camera }, to, start: performance.now(), duration: 300 }
      el!.dataset.moving = 'inertia'
      schedule()
    }
    const zoomIn = () => zoom(1)
    const zoomOut = () => zoom(-1)
    el.addEventListener('map-zoom-in', zoomIn)
    el.addEventListener('map-zoom-out', zoomOut)
    el.addEventListener('map-recenter', recenter)
    paint()
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    el.addEventListener('pointerdown', start)
    // Before capture, the gesture can still leave the viewport.
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', cancel)
    el.addEventListener('lostpointercapture', cancel)
    el.addEventListener('click', click, true)
    el.addEventListener('keydown', keydown)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('dragstart', preventNativeDrag)
    window.addEventListener('blur', onBlur)
    reducedMotion.addEventListener('change', onMotionPreferenceChange)
    return () => {
      el.removeEventListener('map-zoom-in', zoomIn)
      el.removeEventListener('map-zoom-out', zoomOut)
      el.removeEventListener('map-recenter', recenter)
      observer.disconnect()
      cancelAnimationFrame(frame)
      stopCentering()
      cancelGesture()
      stopMomentum()
      el.removeEventListener('pointerdown', start)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', cancel)
      el.removeEventListener('lostpointercapture', cancel)
      el.removeEventListener('click', click, true)
      el.removeEventListener('keydown', keydown)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('dragstart', preventNativeDrag)
      window.removeEventListener('blur', onBlur)
      reducedMotion.removeEventListener('change', onMotionPreferenceChange)
    }
  }, [viewportRef, sceneRef, world])
}
