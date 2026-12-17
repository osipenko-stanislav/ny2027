import { playHover, playObjectClick } from '../audio/player'
import { useEffect, type RefObject } from 'react'
import { createSpringMotion, createSuspension, type SpringMotion } from '../motion/spring'
import { createSparkle } from '../motion/sparkle'
import { motionForObject, suspensionById } from '../motion/presets'
import type { SceneManifest } from '../scene/manifest'

const masks = new WeakMap<HTMLImageElement, ImageData | null>()

function maskFor(image: HTMLImageElement) {
  if (masks.has(image)) return masks.get(image)
  if (!image.complete || !image.naturalWidth) return null
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight))
  canvas.width = Math.max(1, Math.ceil(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.ceil(image.naturalHeight * scale))
  const context = canvas.getContext('2d')
  let mask = null
  try {
    context?.drawImage(image, 0, 0, canvas.width, canvas.height)
    mask = context?.getImageData(0, 0, canvas.width, canvas.height) ?? null
  } catch {
    // A browser may disallow reading pixels from an SVG. Keep its geometric hit area.
  }
  masks.set(image, mask)
  return mask
}

const inverseTransforms = new WeakMap<HTMLElement, DOMMatrix>()

function hitsObject(element: HTMLElement, worldX: number, worldY: number, tolerance = 0) {
  const image = element.firstElementChild
  if (!(image instanceof HTMLImageElement) || !image.complete || !image.naturalWidth) return false
  let inverse = inverseTransforms.get(element)
  if (!inverse) {
    inverse = new DOMMatrix(element.dataset.matrix).inverse()
    inverseTransforms.set(element, inverse)
  }
  const point = inverse.transformPoint({ x: worldX, y: worldY })
  const u = (point.x - parseFloat(element.style.left)) / parseFloat(element.style.width)
  const v = (point.y - parseFloat(element.style.top)) / parseFloat(element.style.height)
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return false
  const mask = maskFor(image)
  if (!mask) return true
  const x = Math.floor(u * mask.width)
  const y = Math.floor(v * mask.height)
  for (let row = Math.max(0, y - tolerance); row <= Math.min(mask.height - 1, y + tolerance); row++) {
    for (let col = Math.max(0, x - tolerance); col <= Math.min(mask.width - 1, x + tolerance); col++) {
      if (mask.data[(row * mask.width + col) * 4 + 3] > 12) return true
    }
  }
  return false
}

export function giftAtPoint(scene: HTMLElement, x: number, y: number) {
  const rect = scene.getBoundingClientRect()
  const scale = rect.width / scene.offsetWidth
  for (const element of document.elementsFromPoint(x, y)) {
    if (!(element instanceof HTMLElement) || !scene.contains(element)) continue
    if (element.dataset.teamId) return undefined
    // Thin outlines can fall between samples when the mask is downscaled.
    if (element.dataset.giftId && hitsObject(element, (x - rect.left) / scale, (y - rect.top) / scale, 2)) {
      return element.dataset.giftId
    }
  }
}

export function useSceneHover(viewportRef: RefObject<HTMLElement | null>, sceneRef: RefObject<HTMLDivElement | null>, manifest: SceneManifest) {
  useEffect(() => {
    const viewport = viewportRef.current
    const scene = sceneRef.current
    if (!viewport || !scene) return
    const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)')
    const controllers = new Map<HTMLElement, SpringMotion>()
    const tapResets = new Map<SpringMotion, number>()
    const members = new Map<SpringMotion, HTMLElement[]>()
    const inView = new Set<HTMLElement>()
    const updateVisibility = () => members.forEach((elements, controller) => {
      controller.setVisible(!document.hidden && elements.some(element => inView.has(element)))
    })
    const motionVisibility = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement
        if (entry.isIntersecting) inView.add(element)
        else inView.delete(element)
      }
      updateVisibility()
    }, { root: viewport })
    document.addEventListener('visibilitychange', updateVisibility)
    const objects = new Map(manifest.objects.map(object => [object.id, object]))
    const placements = new Map(Array.from(scene.querySelectorAll<HTMLElement>('[data-object]'),
      element => [element.dataset.object, element]))
    let hovered: HTMLElement | undefined
    let focused: HTMLElement | undefined
    let idleTask: number | undefined
    const pendingMasks = new Set<HTMLImageElement>()

    function prepareMasks(deadline: IdleDeadline) {
      idleTask = undefined
      while (pendingMasks.size && deadline.timeRemaining() > 2) {
        const image = pendingMasks.values().next().value as HTMLImageElement
        pendingMasks.delete(image)
        if (image.complete && image.naturalWidth) maskFor(image)
      }
      if (pendingMasks.size) idleTask = requestIdleCallback(prepareMasks)
    }

    const visibility = 'requestIdleCallback' in window ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !(entry.target instanceof HTMLImageElement)) continue
        pendingMasks.add(entry.target)
        visibility?.unobserve(entry.target)
      }
      if (pendingMasks.size && idleTask === undefined) idleTask = requestIdleCallback(prepareMasks)
    }, { root: viewport, rootMargin: '200px' }) : undefined
    if (visibility) {
      scene.querySelectorAll<HTMLImageElement>('[data-hover] > img').forEach(image => {
        if (image.complete && image.naturalWidth) visibility.observe(image)
        else image.addEventListener('load', () => visibility.observe(image), { once: true })
      })
    }

    function controllerFor(element: HTMLElement) {
      let controller = controllers.get(element)
      if (controller) return controller
      const object = objects.get(element.dataset.object ?? '')
      const config = object && motionForObject(object)
      const image = element.firstElementChild
      if (!config || !(image instanceof HTMLElement)) return undefined
      const suspension = suspensionById.get(object.id)
      const elements = suspension
        ? suspension.ids.map(id => placements.get(id)).filter(part => part !== undefined)
        : [element]
      if (suspension) {
        const [x, y] = suspension.pivot
        let radius = 0
        const parts = elements.map(part => {
          const matrix = new DOMMatrix(part.dataset.matrix)
          const pivot = matrix.inverse().transformPoint({ x, y })
          const layer = part.firstElementChild as HTMLImageElement
          // The same world-space pivot can lie well outside a cropped image.
          const localX = pivot.x - parseFloat(part.style.left)
          const localY = pivot.y - parseFloat(part.style.top)
          layer.style.transformOrigin = `${localX}px ${localY}px`
          radius = Math.max(radius, Math.abs(localY), Math.abs(parseFloat(part.style.height) - localY))
          const direction = Math.sign(matrix.a * matrix.d - matrix.b * matrix.c)
          return { image: layer, direction }
        })
        controller = createSuspension(parts, radius)
      } else {
        image.style.transformOrigin = config.origin
        controller = config.type === 'sparkle'
          ? createSparkle(image, config)
          : createSpringMotion(image, config.type)
      }
      members.set(controller, elements)
      for (const part of elements) {
        controllers.set(part, controller)
        motionVisibility.observe(part)
      }
      // The pointer or keyboard just reached this part, before the observer's first callback.
      inView.add(element)
      controller.setVisible(!document.hidden)
      return controller
    }

    function select(next?: HTMLElement) {
      if (next === hovered) return
      hovered?.removeAttribute('data-hovered')
      const previous = hovered && controllers.get(hovered)
      const current = next && controllerFor(next)
      hovered = next
      hovered?.setAttribute('data-hovered', '')
      if (previous === current) return
      if (next) playHover(next.dataset.motion, next.dataset.object)
      const keyboard = focused && controllers.get(focused)
      if (previous !== keyboard) previous?.setHovered(false)
      if (current !== keyboard) current?.setHovered(true)
    }

    function move(event: PointerEvent) {
      if (!finePointer.matches || event.pointerType === 'touch' || event.buttons || viewport!.dataset.moving) {
        select()
        return
      }
      const { clientX, clientY } = event
      const rect = scene!.getBoundingClientRect()
      const scale = rect.width / scene!.offsetWidth
      const worldX = (clientX - rect.left) / scale
      const worldY = (clientY - rect.top) / scale
      for (const element of document.elementsFromPoint(clientX, clientY)) {
        if (!(element instanceof HTMLElement) || !element.hasAttribute('data-hover') || !scene!.contains(element)) continue
        if (hitsObject(element, worldX, worldY)) {
          select(element)
          return
        }
      }
      select()
    }

    // A touch can arrive between the lazy image entering the viewport and
    // its alpha mask becoming available. Keep only the most recent tap.
    let pendingTap: AbortController | undefined
    function cancelTap() {
      pendingTap?.abort()
      pendingTap = undefined
    }
    function waitForImage(event: MouseEvent) {
      const element = event.target
      if (!(element instanceof HTMLElement) || !element.matches('[data-hover]') || !event.detail) return
      const image = element.firstElementChild
      if (!(image instanceof HTMLImageElement) || !image.dataset.mobileSrc || image.naturalWidth) return
      event.stopPropagation()
      cancelTap()
      const controller = new AbortController()
      pendingTap = controller
      const { clientX, clientY } = event
      const timeout = window.setTimeout(cancelTap, 1200)
      controller.signal.addEventListener('abort', () => window.clearTimeout(timeout))
      image.addEventListener('load', () => {
        cancelTap()
        if (document.hidden || document.elementFromPoint(clientX, clientY) !== element) return
        // Use the same hit test, gesture suppression and activation as a loaded object.
        element.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX, clientY, detail: 1 }))
      }, { once: true, signal: controller.signal })
      if (!image.hasAttribute('src')) image.src = image.dataset.mobileSrc
    }

    function click(event: MouseEvent) {
      const element = event.target
      if (!(element instanceof HTMLElement) || !element.matches('[data-hover]')) return
      const rect = scene!.getBoundingClientRect()
      const scale = rect.width / scene!.offsetWidth
      if (event.detail !== 0 && !hitsObject(element, (event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale)) return
      if (!element.dataset.teamId && !element.dataset.giftId) {
        playObjectClick(element.dataset.object!, element.dataset.motion)
      }
      if (!finePointer.matches || (event as PointerEvent).pointerType === 'touch' || event.detail === 0) {
        const controller = controllerFor(element)
        if (!controller) return
        window.clearTimeout(tapResets.get(controller))
        controller.setHovered(true)
        tapResets.set(controller, window.setTimeout(() => {
          tapResets.delete(controller)
          if (element !== hovered && element !== focused) controller.setHovered(false)
        }, 180))
      }
    }

    const clear = () => select()
    function focusIn(event: FocusEvent) {
      if (!(event.target instanceof HTMLElement) || !event.target.matches('[role=button]:focus-visible')) return
      focused = event.target
      if (focused !== hovered) controllerFor(focused)?.setHovered(true)
    }
    function focusOut() {
      if (focused && focused !== hovered) controllers.get(focused)?.setHovered(false)
      focused = undefined
    }
    document.addEventListener('pointerdown', cancelTap, true)
    viewport.addEventListener('click', waitForImage, true)
    viewport.addEventListener('click', click)
    viewport.addEventListener('focusin', focusIn)
    viewport.addEventListener('focusout', focusOut)
    viewport.addEventListener('pointermove', move)
    viewport.addEventListener('pointerleave', clear)
    viewport.addEventListener('pointerdown', clear)
    viewport.addEventListener('wheel', clear, { passive: true })
    finePointer.addEventListener('change', clear)
    return () => {
      clear()
      focusOut()
      cancelTap()
      document.removeEventListener('pointerdown', cancelTap, true)
      viewport.removeEventListener('click', waitForImage, true)
      viewport.removeEventListener('click', click)
      viewport.removeEventListener('focusin', focusIn)
      viewport.removeEventListener('focusout', focusOut)
      visibility?.disconnect()
      motionVisibility.disconnect()
      document.removeEventListener('visibilitychange', updateVisibility)
      if (idleTask !== undefined) cancelIdleCallback(idleTask)
      tapResets.forEach(timeout => window.clearTimeout(timeout))
      members.forEach((_, controller) => controller.dispose())
      viewport.removeEventListener('pointermove', move)
      viewport.removeEventListener('pointerleave', clear)
      viewport.removeEventListener('pointerdown', clear)
      viewport.removeEventListener('wheel', clear)
      finePointer.removeEventListener('change', clear)
    }
  }, [viewportRef, sceneRef, manifest])
}
