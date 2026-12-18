import { DotResponse } from '../ui/DotResponse'
import { TitleSwap } from './TitleSwap'
import { Fragment, useLayoutEffect, useState, type RefObject } from 'react'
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
  }}><DotResponse step={grid.step} radius={grid.radius} color={grid.color} x={x} y={y} /></div>
}

export function Scene({ sceneRef, manifest, onOpenTeam, giftLabels, onOpenGift, onOpenWatch }: {
  sceneRef: RefObject<HTMLDivElement | null>
  manifest: SceneManifest
  giftLabels: Record<string, string>
  onOpenWatch: () => void
  onOpenGift: (id: string) => void
  onOpenTeam?: (teamId: string) => void
}) {
  const [closingWatch, setClosingWatch] = useState<SceneManifest['objects'][number]>()
  const [watchReady, setWatchReady] = useState(false)
  const mobile = matchMedia('(pointer: coarse)').matches
  useLayoutEffect(() => {
    const scene = sceneRef.current
    if (!mobile || !scene) return
    const images = Array.from(scene.querySelectorAll<HTMLImageElement>('img[data-mobile-src]'))
    const load = (image: HTMLImageElement) => {
      if (!image.hasAttribute('src')) image.src = image.dataset.mobileSrc!
    }
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) load(entry.target as HTMLImageElement)
    }, { root: scene.parentElement, rootMargin: '350px' })
    images.forEach(image => observer.observe(image))
    return () => observer.disconnect()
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
        const isTitle = object.id === '0:1656'
        const motion = isTitle ? undefined : motionForObject(object)
        const teamId = teamIdForMapObject(object)
        const group = suspensionById.get(object.id)
        const giftId = group ? group.ids.find(id => giftLabels[id]) : giftLabels[object.id] && object.id
        const giftTrigger = giftId === object.id
        const interactive = Boolean(teamId || giftTrigger || (motion && !giftId && !object.envelope))
        function activate() {
          if (object.openVariant && object.asset !== object.openVariant.asset) {
            setClosingWatch(object)
            onOpenWatch()
          }
          if (teamId) onOpenTeam?.(teamId)
          else if (giftId) onOpenGift(giftId)
        }
        const movingClip = motion?.type === 'ornament' && object.clipIds.length === 1
          ? manifest.clips[object.clipIds[0]]
          : undefined
        const localClip = mobile && !movingClip && object.clipIds.length === 1
          ? localClipPolygon(manifest.clips[object.clipIds[0]], object) : undefined
        const fading = closingWatch?.id === object.id
        const placed = (
          <div
            className="scene-placement"
            data-object={object.id}
            data-hover={motion ? true : undefined}
            data-motion={motion?.type}
            data-team-id={teamId}
            data-envelope={object.envelope}
            data-gift-id={giftId}
            data-watch={object.openVariant ? true : undefined}
            data-watch-fade={fading ? (watchReady ? 'playing' : 'loading') : undefined}
            onAnimationEnd={fading ? event => {
              if (event.target === event.currentTarget) setClosingWatch(undefined)
            } : undefined}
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
            onClick={teamId || giftId || object.openVariant ? event => {
              if (teamId || event.detail === 0) return activate()
              if (!sceneRef.current) return
              const hit = giftAtPoint(sceneRef.current, event.clientX, event.clientY)
              if (hit === object.id) activate()
              else if (hit && giftLabels[hit]) onOpenGift(hit)
            } : undefined}
            onKeyDown={interactive ? event => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              if (teamId || giftId || object.openVariant) activate()
              else event.currentTarget.click()
            } : undefined}
          >
            <img key={object.asset.file} className="scene-motion"
              onLoad={fading ? () => setWatchReady(true) : undefined}
              style={movingClip ? { clipPath: localClipPolygon(movingClip, object) } : undefined} src={mobile ? undefined : assetBase + object.asset.file} data-mobile-src={mobile ? assetBase + (/\.(webp|png)$/i.test(object.asset.file) ? 'mobile/' : '') + object.asset.file : undefined} onError={mobile ? event => { const image = event.currentTarget; const original = assetBase + object.asset!.file; if (image.src !== new URL(original, document.baseURI).href) image.src = original } : undefined} alt="" draggable={false} decoding="async" />
            {isTitle && <TitleSwap />}
          </div>
        )
        const clipped = (movingClip || localClip ? [] : object.clipIds).reduceRight(
          (child, id) => <div className="scene-clip" style={{ clipPath: clipPolygon(manifest.clips[id]) }}>{child}</div>,
          placed,
        )
        return <Fragment key={object.id}>
          {fading && closingWatch.placement && closingWatch.asset && (
            <img className="watch-previous" alt="" draggable={false}
              src={assetBase + (mobile ? 'mobile/' : '') + closingWatch.asset.file}
              style={{
                left: closingWatch.placement.x, top: closingWatch.placement.y,
                width: closingWatch.placement.width, height: closingWatch.placement.height,
                transformOrigin: `${-closingWatch.placement.x}px ${-closingWatch.placement.y}px`,
                transform: `matrix(${closingWatch.transform.join(',')})`,
                clipPath: localClipPolygon(manifest.clips[closingWatch.clipIds[0]], closingWatch),
              }} />
          )}
          {clipped}
        </Fragment>
      })}
    </div>
  )
}
