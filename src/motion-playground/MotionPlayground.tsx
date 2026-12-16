import { useEffect, useRef, type FocusEvent, type PointerEvent } from 'react'
import type { SceneManifest } from '../scene/manifest'
import { assetBase } from '../scene/manifest'
import { createSpringMotion, type SpringMotion } from '../motion/spring'
import { createSparkle } from '../motion/sparkle'
import { motionForObject, type ObjectMotion } from '../motion/presets'
import './motion-playground.css'

const demos: Array<{
  id: string
  note: string
}> = [
  { id: '0:1819', note: 'Пружинный отклик при наведении' },
  { id: '0:1662', note: 'Импульс от точки крепления' },
  { id: '0:1667', note: 'Импульс от точки крепления' },
  { id: '0:1674', note: 'Импульс от точки крепления' },
  { id: '0:1736', note: 'Импульс от точки крепления' },
  { id: '0:1821', note: 'Импульс от точки крепления' },
  { id: '0:1782', note: 'Покачивание от точки крепления' },
  { id: '0:1804', note: 'Покачивание от точки крепления' },
  { id: '0:1869', note: 'Покачивание от точки крепления' },
  { id: '0:2098', note: 'Покачивание от точки крепления' },
  { id: '0:2377', note: 'Покачивание от точки крепления' },
  { id: '0:1918', note: 'Отдельная вспышка без вращения' },
  { id: '0:1958', note: 'Отдельная вспышка без вращения' },
]

function sceneFrame(width: number, height: number, matrix: number[]) {
  const [a, b, c, d] = matrix
  const transformedWidth = Math.abs(a) * width + Math.abs(c) * height
  const transformedHeight = Math.abs(b) * width + Math.abs(d) * height
  const fit = Math.min(220 / transformedWidth, 136 / transformedHeight)
  return {
    width: width * fit,
    height: height * fit,
    transform: `matrix(${a}, ${b}, ${c}, ${d}, 0, 0)`,
  }
}

function DemoCard({ object, config, note }: {
  object: NonNullable<SceneManifest['objects'][number]>
  config: ObjectMotion
  note: string
}) {
  const { type, origin } = config
  const motionNode = useRef<HTMLDivElement>(null)
  const motion = useRef<SpringMotion | null>(null)
  const pointerInside = useRef(false)
  const focusVisible = useRef(false)
  const active = useRef(false)

  useEffect(() => {
    const node = motionNode.current
    if (!node) return
    motion.current = type === 'sparkle'
      ? createSparkle(node, config)
      : createSpringMotion(node, type)
    node.style.transformOrigin = origin
    let inView = false
    const updateVisibility = () => motion.current?.setVisible(inView && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      updateVisibility()
    })
    motion.current.setVisible(false)
    observer.observe(node.parentElement!)
    document.addEventListener('visibilitychange', updateVisibility)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', updateVisibility)
      motion.current?.dispose()
      motion.current = null
    }
  }, [config, origin, type])

  function updateHover() {
    const next = pointerInside.current || focusVisible.current
    if (next === active.current) return
    active.current = next
    motion.current?.setHovered(next)
  }

  function onPointerEnter(event: PointerEvent<HTMLButtonElement>) {
    pointerInside.current = true
    if (event.pointerType !== 'touch') updateHover()
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === 'touch') updateHover()
  }

  function onPointerLeave() {
    pointerInside.current = false
    updateHover()
  }

  function onFocus(event: FocusEvent<HTMLButtonElement>) {
    focusVisible.current = event.currentTarget.matches(':focus-visible')
    updateHover()
  }

  function onBlur() {
    focusVisible.current = false
    updateHover()
  }

  if (!object.asset || !object.placement) return null
  const frame = sceneFrame(object.placement.width, object.placement.height, object.transform)

  return (
    <article className="motion-demo">
      <button
        className="motion-demo-stage"
        type="button"
        aria-label={`${object.name}. Наведите курсор или переведите фокус, чтобы увидеть реакцию`}
        onPointerEnter={onPointerEnter}
        onPointerDown={onPointerDown}
        onPointerLeave={onPointerLeave}
        onFocus={onFocus}
        onBlur={onBlur}
      >
        <div className="motion-demo-scene" style={{ ...frame, transformOrigin: '50% 50%' }}>
          <div className="motion-demo-motion" ref={motionNode}>
            <img
              className="motion-demo-asset"
              src={assetBase + object.asset.file}
              alt=""
              draggable={false}
            />
          </div>
        </div>
      </button>
      <div className="motion-demo-details">
        <div className="motion-demo-copy">
          <h2>{object.name}</h2>
          <p>{note}</p>
        </div>
        <span className="motion-demo-type">{type === 'envelope' ? 'Lift' : type === 'ornament' ? 'Pendulum' : type === 'rosette' ? 'Spin' : type === 'tilt' ? 'Tilt' : 'Sparkle'}</span>
      </div>
    </article>
  )
}

export function MotionPlayground({ manifest }: { manifest: SceneManifest }) {
  const items = demos.flatMap(demo => {
    const object = manifest.objects.find(object => object.id === demo.id)
    const config = object && motionForObject(object)
    return object?.asset && object.placement && config ? [{ ...demo, object, config }] : []
  })

  return (
    <main className="motion-playground">
      <header className="motion-playground-header">
        <div className="motion-playground-title">
          <a className="motion-playground-back" href="/" aria-label="Вернуться к карте">← Карта</a>
          <h1>Motion Playground</h1>
        </div>
        <p className="motion-playground-instruction">Наведите курсор на объект или выберите его клавишей Tab</p>
      </header>
      <section className="motion-playground-grid" aria-label="Конверты, подвески и розетки с пружинной моделью движения">
        {items.map(({ id, config, note, object }) => (
          <DemoCard
            key={id}
            object={object}
            config={config}
            note={note}
          />
        ))}
      </section>
    </main>
  )
}
