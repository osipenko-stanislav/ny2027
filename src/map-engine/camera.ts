import { mapConfig } from '../config/map'

export type Camera = { x: number; y: number; scale: number }
export type Viewport = { width: number; height: number }

export function viewportScale(viewport: Viewport, world: Viewport): number {
  const cover = Math.max(viewport.width / world.width, viewport.height / world.height)
  const preferred = viewport.width <= mapConfig.camera.compactWidth
    ? Math.min(mapConfig.camera.portraitScale,
      (viewport.width - mapConfig.camera.compactGutter) / mapConfig.camera.titleWidth)
    : mapConfig.camera.desktopScale
  return Math.max(preferred, cover * 1.08)
}

function clampAxis(center: number, visibleSize: number, worldSize: number) {
  const half = visibleSize / 2
  return half >= worldSize / 2 ? worldSize / 2 : Math.max(half, Math.min(worldSize - half, center))
}

export function clampCamera(camera: Camera, viewport: Viewport, world: Viewport): Camera {
  return {
    x: clampAxis(camera.x, viewport.width / camera.scale, world.width),
    y: clampAxis(camera.y, viewport.height / camera.scale, world.height),
    scale: camera.scale,
  }
}

export function cameraTransform(camera: Camera, viewport: Viewport): string {
  const tx = viewport.width / 2 - camera.x * camera.scale
  const ty = viewport.height / 2 - camera.y * camera.scale
  return `translate3d(${tx}px, ${ty}px, 0) scale(${camera.scale})`
}

export function moveCamera(camera: Camera, dx: number, dy: number): Camera {
  return { ...camera, x: camera.x - dx / camera.scale, y: camera.y - dy / camera.scale }
}
