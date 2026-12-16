import { Fragment, useLayoutEffect, type RefObject } from 'react'
import { assetBase, type SceneManifest } from './manifest'
import { motionForObject, suspensionById } from '../motion/presets'
import { giftAtPoint } from '../interactions/useSceneHover'
import { teamIdForMapObject } from '../../shared/team-map.mjs'

function clipPolygon({ transform: [a, b, c, d, x, y], width, height }: SceneManifest['clips'][string]) {
  const corners = [[0, 0], [width, 0], [width, height], [0, height]]
  const points = corners.map(([u, v]) => `${a * u + c * v + x}px ${b * u + d * v + y}px`)
  return `polygon(${points.join(', ')})`
}

function localClipPolygon(clip: SceneManifest['clips'][string], object: SceneManifest['objects'][number]) {
  const [a, b, c, d, tx, ty] = object.transform
  const [ca, cb, cc, cd, cx, cy] = clip.transform
  const determinant = a * d - b * c
  const placement = object.placement!
  const points = [[0, 0], [clip.width, 0], [clip.width, clip.height], [0, clip.height]].map(([u, v]) => {
    const worldX = ca * u + cc * v + cx - tx
    const worldY = cb * u + cd * v + cy - ty
    return `${(d * worldX - c * worldY) / determinant - placement.x}px ${(-b * worldX + a * worldY) / determinant - placement.y}px`
  })
  return `polygon(${points.join(', ')})`
}

function SceneGrid({ grid }: { grid: SceneManifest['grid'] }) {
  const x = ((grid.x + grid.firstCenter[0]) % grid.step + grid.step) % grid.step
  const y = ((grid.y + grid.firstCenter[1]) % grid.step + grid.step) % grid.step
  return <div className="scene-grid" style={{
    inset: 0,
    backgroundImage: `radial-gradient(circle at ${x}px ${y}px, ${grid.color} ${grid.radius - 0.5}px, transparent ${grid.radius + 0.5}px)`,
    backgroundSize: `${grid.step}px ${grid.step}px`,
  }} />
}

export function Scene({ sceneRef, manifest, onOpenTeam, giftLabels, onOpenGift }: {
  sceneRef: RefObject<HTMLDivElement | null>
  manifest: SceneManifest
  giftLabels: Record<string, string>
  onOpenGift: (id: string) => void
  onOpenTeam?: (teamId: string) => void
}) {
  const mobile = matchMedia('(pointer: coarse)').matches
  useLayoutEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const images = Array.from(scene.querySelectorAll<HTMLImageElement>('img[data-mobile-src]'))
    let active = true
    let running = 0
    const eviction = new Map<HTMLImageElement, number>()
    const sourceFor = (image: HTMLImageElement) => {
      const original = image.dataset.mobileSrc!
      const pixels = Number(image.dataset.pixelWidth)
      const height = Number(image.dataset.pixelHeight)
      if (!pixels || !height || !/\.(webp|png)$/i.test(original)) return original
      const rect = image.getBoundingClientRect()
      const ratio = Math.max(rect.width / pixels, rect.height / height) * devicePixelRatio
      const tier = mobile ? 'mobile/' : ratio <= .5 ? 'mobile/' : ratio <= .75 ? 'desktop/' : ''
      return assetBase + tier + original.slice(assetBase.length)
    }
    const queue = new Set<HTMLImageElement>()
    const pump = () => {
      while (active && running < (mobile ? 3 : 6) && queue.size) {
        const image = queue.values().next().value!
        queue.delete(image)
        if (image.hasAttribute('src')) continue
        running++
        image.src = sourceFor(image)
        void image.decode().catch(() => {}).finally(() => { running--; pump() })
      }
    }
    const load = (image: HTMLImageElement) => {
      if (!image.hasAttribute('src')) queue.add(image)
    }
    const viewport = scene.parentElement!.getBoundingClientRect()
    for (const image of images) {
      const rect = image.getBoundingClientRect()
      if (rect.right > viewport.left && rect.left < viewport.right && rect.bottom > viewport.top && rect.top < viewport.bottom) {
        image.src = sourceFor(image)
      }
    }
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) load(entry.target as HTMLImageElement)
        else queue.delete(entry.target as HTMLImageElement)
      }
      pump()
    }, { root: scene.parentElement, rootMargin: '350px' })
    images.forEach(image => observer.observe(image))
    const retention = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const image = entry.target as HTMLImageElement
        window.clearTimeout(eviction.get(image))
        eviction.delete(image)
        if (!entry.isIntersecting) eviction.set(image, window.setTimeout(() => {
          eviction.delete(image)
          if (image.parentElement?.contains(document.activeElement)) return
          queue.delete(image)
          image.removeAttribute('src')
        }, 20000))
      }
    }, { root: scene.parentElement, rootMargin: mobile ? '1000px' : '1800px' })
    images.forEach(image => retention.observe(image))
    return () => { active = false; queue.clear(); observer.disconnect(); retention.disconnect(); eviction.forEach(timer => window.clearTimeout(timer)) }
  }, [mobile, manifest, sceneRef])
  return (
    <div ref={sceneRef} className="scene" style={{
      width: manifest.world.width,
      height: manifest.world.height,
      backgroundColor: manifest.world.background,
    }}>
      <SceneGrid grid={manifest.grid} />
      {manifest.objects.map(object => {
        if (!object.asset || !object.placement) return null
        const { x, y, width, height } = object.placement
        const [a, b, c, d, tx, ty] = object.transform
        const [originX, originY] = object.transformOrigin
        const left = tx + a * originX + c * originY - originX
        const top = ty + b * originX + d * originY - originY
        const motion = motionForObject(object)
        const teamId = teamIdForMapObject(object)
        const group = suspensionById.get(object.id)
        const giftId = group ? group.ids.find(id => giftLabels[id]) : giftLabels[object.id] && object.id
        const giftTrigger = giftId === object.id
        const interactive = Boolean(teamId || giftTrigger || (motion && !giftId))
        function activate() {
          if (teamId) onOpenTeam?.(teamId)
          else if (giftId) onOpenGift(giftId)
        }
        const movingClip = motion?.type === 'ornament' && object.clipIds.length === 1
          ? manifest.clips[object.clipIds[0]]
          : undefined
        const localClip = !movingClip && object.clipIds.length === 1
          ? localClipPolygon(manifest.clips[object.clipIds[0]], object) : undefined
        const placed = (
          <div
            className="scene-placement"
            data-object={object.id}
            data-hover={motion ? true : undefined}
            data-motion={motion?.type}
            data-team-id={teamId}
            data-gift-id={giftId}
            data-matrix={motion ? `matrix(${object.transform.join(', ')})` : undefined}
            style={{
              left: x, top: y, width, height,
              clipPath: localClip,
              transformOrigin: `${originX - x}px ${originY - y}px`,
              transform: `matrix(${a}, ${b}, ${c}, ${d}, ${left}, ${top})`,
            }}
            role={interactive ? 'button' : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-label={teamId ? `Открыть команду: ${object.name.replace(/^(Карточка •|Конверт •)\s*/, '')}` : giftLabels[object.id] ?? object.name}
            aria-hidden={!interactive}
            onClick={teamId || giftId ? event => {
              if (teamId || event.detail === 0) return activate()
              if (!sceneRef.current) return
              const hit = giftAtPoint(sceneRef.current, event.clientX, event.clientY)
              if (hit) onOpenGift(hit)
            } : undefined}
            onKeyDown={interactive ? event => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              if (teamId || giftId) activate()
              else event.currentTarget.click()
            } : undefined}
          >
            <img className="scene-motion" style={movingClip ? { clipPath: localClipPolygon(movingClip, object) } : undefined} data-mobile-src={assetBase + object.asset.file} data-pixel-width={object.asset.pixels?.[0]} data-pixel-height={object.asset.pixels?.[1]} onError={event => { const image = event.currentTarget; const original = assetBase + object.asset!.file; if (image.src !== new URL(original, document.baseURI).href) image.src = original } alt="" draggable={false} decoding="async" />
          </div>
        )
        const clipped = (movingClip || localClip ? [] : object.clipIds).reduceRight(
          (child, id) => <div className="scene-clip" style={{ clipPath: clipPolygon(manifest.clips[id]) }}>{child}</div>,
          placed,
        )
        return <Fragment key={object.id}>{clipped}</Fragment>
      })}
    </div>
  )
}
